"""Admin runs payouts from the screen; the farmer sees each lot's own share."""
from app import db as app_db
from app.models import AuditLog, Farmer, Lot, OrderAllocation, Payout, User
from sqlalchemy import select
from tests.test_delivery_payout import deliver, placed
from tests.test_lots import ADMIN, AGENT1, FARMER, client, rows
from tests.test_orders import BUYER, login, _tokens  # noqa: F401

URL = "/api/v1/admin/payouts"


def test_only_admin_sees_or_runs_payouts():
    for phone in (BUYER, FARMER, AGENT1):
        assert client.get(URL, headers=login(phone)).status_code == 403
        assert client.post(f"{URL}/run", headers=login(phone)).status_code == 403
    assert client.get(URL).status_code == 401
    assert client.post(f"{URL}/run").status_code == 401


def test_admin_runs_payouts_once_and_the_run_is_audited():
    o = placed()
    h = login(ADMIN)
    assert client.get(URL, headers=h).json() == {"dueOrders": 0, "payouts": []}  # not delivered yet
    deliver(o["id"], login(BUYER))
    assert client.get(URL, headers=h).json()["dueOrders"] == 1
    r = client.post(f"{URL}/run", headers=h)
    assert r.status_code == 200 and r.json()["paid"] >= 1
    body = client.get(URL, headers=h).json()
    assert body["dueOrders"] == 0
    assert round(sum(p["amount"] for p in body["payouts"]) * 100) == sum(p.amount_poisha for p in rows(Payout))
    assert {p["state"] for p in body["payouts"]} == {"succeeded"}
    assert "bkash" not in str(body).lower() and "+880" not in str(body)
    assert client.post(f"{URL}/run", headers=h).json()["paid"] == 0
    assert [a.actor_user_id is not None for a in rows(AuditLog) if a.action == "payout.run"] == [True, True]


def test_stuck_payout_is_listed_first_with_its_reason():
    o = placed()
    with app_db.SessionLocal() as s:
        for f in s.scalars(select(Farmer)):
            f.bkash_number = f.user_id = None
        s.commit()
    deliver(o["id"], login(BUYER))
    h = login(ADMIN)
    assert client.post(f"{URL}/run", headers=h).json()["needsAttention"] >= 1
    top = client.get(URL, headers=h).json()["payouts"][0]
    assert top["state"] == "needs_attention" and top["reason"]


def test_farmer_sees_each_lots_own_share_adding_up_to_the_payout():
    o = placed()
    with app_db.SessionLocal() as s:
        farmer_id = s.scalars(select(Lot.farmer_id).join(OrderAllocation, OrderAllocation.lot_id == Lot.id)
                              .where(OrderAllocation.order_id == o["id"])).first()
        user = s.scalars(select(User).where(User.phone == FARMER)).one()
        for f in s.scalars(select(Farmer).where(Farmer.user_id == user.id)):
            f.user_id = None
        s.flush()
        s.get(Farmer, farmer_id).user_id = user.id
        s.commit()
    mine = lambda: client.get("/api/v1/farmers/me/lots", headers=login(FARMER)).json()  # noqa: E731
    assert all(l["payout"] is None for l in mine())
    deliver(o["id"], login(BUYER))
    client.post(f"{URL}/run", headers=login(ADMIN))
    shares = [l["payout"] for l in mine() if l["payout"]]
    assert shares and all(p["state"] == "succeeded" for p in shares)
    assert round(sum(p["amount"] for p in shares) * 100) == sum(
        p.amount_poisha for p in rows(Payout) if p.farmer_id == farmer_id)
