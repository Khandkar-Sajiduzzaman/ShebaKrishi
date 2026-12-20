"""Dec 19: confirm delivery, simulator payout, internal job endpoint (ADR-7)."""
import pytest
from sqlalchemy import func, select

from app import db as app_db
from app.config import settings
from app.models import AuditLog, Buyer, Farmer, LedgerEntry, Lot, Order, Payout, User
from tests.test_lots import ADMIN, AGENT1, AGENT2, FARMER, client, local_store, rows  # noqa: F401
from tests.test_orders import BUYER, BUYER2, STOCK, login, order, stock, _tokens  # noqa: F401

TOKEN = "job-token-" + "x" * 32


@pytest.fixture(autouse=True)
def job_token(monkeypatch):
    monkeypatch.setattr(settings, "job_token", TOKEN)


def deliver(oid, h):
    return client.post(f"/api/v1/orders/{oid}/deliver", headers=h)


def job(name="payout", token=TOKEN):
    return client.post(f"/internal/jobs/{name}", headers={"X-Job-Token": token} if token is not None else {})


def placed(kg=100):
    stock()
    r = order(kg=kg)
    assert r.status_code == 201, r.text
    return r.json()


def test_buyer_confirms_delivery_and_replay_changes_nothing():
    o = placed()
    r = deliver(o["id"], login(BUYER))
    assert r.status_code == 200 and r.json()["state"] == "delivered"
    with app_db.SessionLocal() as s:
        assert {l.state for l in s.scalars(select(Lot).where(Lot.state != "listed"))} == {"delivered"}
        n = s.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.action == "order.deliver"))
    assert n == 1
    assert deliver(o["id"], login(BUYER)).json()["state"] == "delivered"
    with app_db.SessionLocal() as s:
        assert s.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.action == "order.deliver")) == 1


def test_lot_already_picked_still_delivers():
    o = placed()
    with app_db.SessionLocal() as s:
        s.get(Lot, "L-9003").state = "picked"
        s.commit()
    assert deliver(o["id"], login(BUYER)).json()["state"] == "delivered"
    assert {l.state for l in rows(Lot) if l.id in ("L-9003", "L-9004")} == {"delivered"}


def test_who_may_confirm_delivery():
    o = placed()
    with app_db.SessionLocal() as s:
        u = User(phone=BUYER2, role="buyer")
        s.add(u)
        s.flush()
        s.add(Buyer(id="B-2", user_id=u.id, business_name="Other", address="x", lat=23.8, lng=90.4))
        s.commit()
    assert deliver(o["id"], login(BUYER2)).status_code == 404  # someone else's order looks missing
    assert deliver(o["id"], login(FARMER)).status_code == 403
    assert client.post(f"/api/v1/orders/{o['id']}/deliver").status_code == 401
    assert deliver("ORD-0", login(ADMIN)).status_code == 404
    assert deliver(o["id"], login(AGENT1)).status_code == 403  # the order's lots are all at H-2, AGENT1 runs H-1
    assert deliver(o["id"], login(AGENT2)).status_code == 200


def test_cancelled_order_cannot_be_delivered():
    o = placed()
    with app_db.SessionLocal() as s:
        s.get(Order, o["id"]).state = "cancelled"
        s.commit()
    assert deliver(o["id"], login(BUYER)).status_code == 409


def test_job_endpoint_needs_the_token(monkeypatch):
    assert job(token=None).status_code == 401
    assert job(token="wrong").status_code == 401
    monkeypatch.setattr(settings, "job_token", "")  # unset on the server: nothing matches, not even an empty header
    assert job(token="").status_code == 401
    monkeypatch.setattr(settings, "job_token", TOKEN)
    assert job("nope").status_code == 404
    assert job().json() == {"job": "payout", "paid": 0, "needsAttention": 0}


def test_payout_pays_each_farmer_once_and_ledger_stays_zero():
    o = placed()
    assert job().json()["paid"] == 0  # nothing delivered yet
    deliver(o["id"], login(BUYER))
    first = job().json()
    assert first["paid"] >= 2
    with app_db.SessionLocal() as s:
        pays = s.scalars(select(Payout)).all()
        assert len(pays) == first["paid"] and {p.state for p in pays} == {"succeeded"}
        assert len({p.idempotency_key for p in pays}) == len(pays)
        assert sum(p.amount_poisha for p in pays) == o["split"]["farmersPoisha"]
        assert {l.state for l in s.scalars(select(Lot).where(Lot.state != "listed"))} == {"paid"}
        for txn in {e.txn_id for e in s.scalars(select(LedgerEntry))}:
            assert sum(e.amount_poisha for e in s.scalars(select(LedgerEntry).where(LedgerEntry.txn_id == txn))) == 0
        assert s.scalar(select(func.sum(LedgerEntry.amount_poisha)).where(LedgerEntry.account.like("farmer:%"))) == 0
        assert s.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.action == "payout.succeed")) == len(pays)
    again = job().json()
    assert again["paid"] == 0
    assert len(rows(Payout)) == first["paid"]
    n_ledger = len(rows(LedgerEntry))
    job()
    assert len(rows(LedgerEntry)) == n_ledger  # a rerun writes nothing


def test_farmer_without_a_phone_is_flagged_not_paid():
    o = placed()
    with app_db.SessionLocal() as s:
        f = s.get(Farmer, "F-117")
        f.user_id = None
        s.commit()
    deliver(o["id"], login(BUYER))
    assert job().json()["needsAttention"] == 1  # the stuck payout is surfaced, not silently skipped
    with app_db.SessionLocal() as s:
        bad = s.scalars(select(Payout).where(Payout.farmer_id == "F-117")).one()
        assert bad.state == "needs_attention" and bad.last_error
        assert s.scalar(select(func.count()).select_from(LedgerEntry).where(LedgerEntry.payout_id == bad.id)) == 0
        assert {l.state for l in s.scalars(select(Lot).where(Lot.id == "L-9003"))} == {"delivered"}


def test_flagged_payout_is_retried_once_the_farmer_has_a_number():
    o = placed()
    with app_db.SessionLocal() as s:
        s.get(Farmer, "F-117").user_id = None
        s.commit()
    deliver(o["id"], login(BUYER))
    job()
    with app_db.SessionLocal() as s:
        s.get(Farmer, "F-117").bkash_number = "01711111111"
        s.commit()
    job()
    with app_db.SessionLocal() as s:
        p = s.scalars(select(Payout).where(Payout.farmer_id == "F-117")).one()  # same row, not a second payout
        assert p.state == "succeeded" and p.last_error is None and p.bkash_number == "01711111111"
        assert {l.state for l in s.scalars(select(Lot).where(Lot.id == "L-9003"))} == {"paid"}
        assert sum(e.amount_poisha for e in s.scalars(select(LedgerEntry).where(LedgerEntry.txn_id == p.idempotency_key))) == 0


def test_one_failing_order_does_not_break_the_job(monkeypatch):
    from app.payouts import service as payouts
    o = placed()
    deliver(o["id"], login(BUYER))
    real = payouts._pay_order
    monkeypatch.setattr(payouts, "_pay_order", lambda db, order: 1 / 0)
    assert job().json()["paid"] == 0  # 200, not a 500
    assert not rows(Payout)  # the failed attempt rolled back
    monkeypatch.setattr(payouts, "_pay_order", real)
    assert job().json()["paid"] >= 2


def test_short_job_token_is_refused_at_startup():
    from app.config import Settings
    with pytest.raises(ValueError):
        Settings(jwt_secret="j" * 32, job_token="too-short")
    assert Settings(jwt_secret="j" * 32, job_token="").job_token == ""
