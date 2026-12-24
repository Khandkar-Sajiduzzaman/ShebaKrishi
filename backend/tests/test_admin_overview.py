"""Admin overview counts real rows, leaves out cancelled orders, and says None when nothing was measured."""
from datetime import timedelta

from app import clock, db as app_db
from app.models import PaikarQuote, Payout, User
from sqlalchemy import select
from tests.test_delivery_payout import deliver, placed
from tests.test_lots import ADMIN, AGENT1, FARMER, client, rows
from tests.test_orders import BUYER, login, _tokens  # noqa: F401

URL = "/api/v1/admin/overview"


def get():
    r = client.get(URL, headers=login(ADMIN))
    assert r.status_code == 200
    return r.json()


def quote(hub, price):
    with app_db.SessionLocal() as s:
        # two days old, so it still covers a lot received yesterday
        s.add(PaikarQuote(hub_id=hub, crop_id="tomato", date=clock.today() - timedelta(days=2), price_poisha=price,
                          reported_by=s.scalar(select(User.id).limit(1))))
        s.commit()


def test_only_admin_sees_the_overview():
    for phone in (BUYER, FARMER, AGENT1):
        assert client.get(URL, headers=login(phone)).status_code == 403
    assert client.get(URL).status_code == 401


def test_empty_database_has_no_uplift_and_no_weeks():
    body = get()
    assert body["kpis"] == {"orderValue": 0, "orders": 0, "activeFarmers": 0, "paidToFarmers": 0, "upliftPct": None}
    assert body["weekly"] == []
    assert [h["kgWeek"] for h in body["hubs"]] == [0, 0]


def test_cancelled_order_is_not_counted():
    o = placed()
    assert get()["kpis"]["orderValue"] == 4100 and get()["kpis"]["orders"] == 1  # 100 kg at 41
    assert client.post(f"/api/v1/orders/{o['id']}/cancel", headers=login(BUYER)).status_code == 200
    assert get()["kpis"]["orderValue"] == 0 and get()["kpis"]["orders"] == 0


def test_delivered_order_without_a_quote_shows_our_price_only():
    deliver(placed()["id"], login(BUYER))
    body = get()
    assert body["kpis"]["upliftPct"] is None
    assert [(w["farmer"], w["paikar"]) for w in body["weekly"]] == [(35, None)]


def test_uplift_and_payouts_follow_a_delivered_order():
    quote("H-1", 2800)
    quote("H-2", 2800)
    o = placed()
    assert get()["weekly"] == []  # not delivered yet
    deliver(o["id"], login(BUYER))
    client.post("/api/v1/admin/payouts/run", headers=login(ADMIN))
    body = get()
    monday = clock.today() - timedelta(days=clock.today().weekday())
    assert body["weekly"] == [{"week": monday.isoformat(), "farmer": 35, "paikar": 28}]
    assert body["kpis"]["upliftPct"] == 25
    assert round(body["kpis"]["paidToFarmers"] * 100) == sum(p.amount_poisha for p in rows(Payout)) > 0
