"""Cancel before a van is planned: stock returns, the ledger nets to zero, nothing is erased."""
from sqlalchemy import func, select

from app import db as app_db
from app.models import Buyer, LedgerEntry, Lot, Order, OrderAllocation, User
from tests.test_lots import ADMIN, AGENT1, FARMER, client, rows
from tests.test_orders import BUYER, BUYER2, login, order, stock, _tokens  # noqa: F401


def cancel(oid, h):
    return client.post(f"/api/v1/orders/{oid}/cancel", headers=h)


def placed(kg=100):
    stock()
    r = order(kg=kg)
    assert r.status_code == 201, r.text
    return r.json()


def test_cancel_relists_stock_and_nets_every_account_to_zero():
    o = placed()
    before = {l.id: l.farmer_price_poisha for l in rows(Lot)}
    r = cancel(o["id"], login(BUYER))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["state"] == "cancelled" and body["pool"] == [] and body["route"] is None
    assert body["split"] == o["split"]  # the bill that was cancelled stays readable
    assert body["timeline"][-1]["event"] == "cancelled"
    assert {l.state for l in rows(Lot)} == {"listed"}
    assert {l.id: l.farmer_price_poisha for l in rows(Lot)} == before
    assert rows(OrderAllocation) == []
    with app_db.SessionLocal() as s:
        sums = s.execute(select(LedgerEntry.account, func.sum(LedgerEntry.amount_poisha))
                         .where(LedgerEntry.order_id == o["id"]).group_by(LedgerEntry.account)).all()
        assert sums and all(total == 0 for _, total in sums)


def test_cancel_twice_changes_nothing_and_stock_can_be_sold_again():
    o = placed()
    cancel(o["id"], login(BUYER))
    n = len(rows(LedgerEntry))
    assert cancel(o["id"], login(BUYER)).json()["state"] == "cancelled"
    assert len(rows(LedgerEntry)) == n
    again = order(kg=100, key="after-cancel-0001")
    assert again.status_code == 201, again.text
    assert again.json()["id"] != o["id"]


def test_cancel_refused_once_a_van_is_planned():
    o = placed()
    with app_db.SessionLocal() as s:
        s.get(Order, o["id"]).state = "scheduled"
        s.commit()
    r = cancel(o["id"], login(BUYER))
    assert r.status_code == 409 and r.json()["error"]["code"] == "too_late_to_cancel"
    assert len(rows(OrderAllocation)) == len(o["pool"])


def test_cancelled_order_cannot_be_delivered():
    o = placed()
    cancel(o["id"], login(ADMIN))
    r = client.post(f"/api/v1/orders/{o['id']}/deliver", headers=login(BUYER))
    assert r.status_code == 409 and r.json()["error"]["code"] == "order_cancelled"


def test_only_the_buyer_or_admin_cancels_and_lists():
    o = placed()
    with app_db.SessionLocal() as s:
        u = User(phone=BUYER2, role="buyer")
        s.add(u)
        s.flush()
        s.add(Buyer(id="B-2", address="Mirpur", user_id=u.id, business_name="Other Mart", lat=23.8, lng=90.4))
        s.commit()
    assert cancel(o["id"], login(BUYER2)).status_code == 404
    for phone in (AGENT1, FARMER):
        assert cancel(o["id"], login(phone)).status_code == 403
        assert client.get("/api/v1/orders", headers=login(phone)).status_code == 403
    assert client.get("/api/v1/orders", headers=login(BUYER2)).json() == []
    mine = client.get("/api/v1/orders", headers=login(BUYER)).json()
    assert [(x["id"], x["totalPoisha"], x["state"]) for x in mine] == [(o["id"], o["split"]["totalPoisha"], "placed")]
    assert [x["id"] for x in client.get("/api/v1/orders", headers=login(ADMIN)).json()] == [o["id"]]


def test_view_money_matches_the_ledger():
    o = placed()
    s = o["split"]
    assert s["totalPoisha"] == s["farmersPoisha"] + s["hubPoisha"] + s["deliveryPoisha"] + s["platformPoisha"]
    assert o["farmerPrice"] == round(s["farmersPoisha"] / o["kg"]) / 100
    assert o["deliveryFee"] == s["deliveryPoisha"] / 100
