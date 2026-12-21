"""Dec 15: place and read orders. Tests check rules (sums, replay, errors), not which lots the pool picks."""
import pytest
import re
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from app import db as app_db
from app.models import Buyer, LedgerEntry, Lot, Order, OrderAllocation, User
from app.orders.service import rhu
from tests.test_lots import ADMIN, AGENT1, FARMER, client, hdr, local_store, rows  # noqa: F401

BUYER, BUYER2 = "+8801700000004", "+8801700000099"
KEY = "order-key-0001"
TOKENS = {}
STOCK = [("F-101", "H-1", 60_000), ("F-102", "H-1", 60_000), ("F-117", "H-2", 60_000), ("F-123", "H-2", 60_000)]


def stock(items=STOCK, price=3500, age_h=1, grade="B"):
    with app_db.SessionLocal() as s:
        for n, (farmer, hub, g) in enumerate(items, 1):
            s.add(Lot(id=f"L-9{n:03d}", client_lot_id=f"seed-{n:08d}", hub_id=hub, farmer_id=farmer, crop_id="tomato",
                      weight_g=g, state="listed", grade=grade, farmer_price_poisha=price,
                      graded_at=datetime.now(timezone.utc) - timedelta(hours=age_h)))
        s.commit()


@pytest.fixture(autouse=True)
def _tokens():  # one login per phone per test: the OTP resend limit blocks a second request
    TOKENS.clear()


def login(phone):
    if phone not in TOKENS:
        TOKENS[phone] = hdr(phone)
    return TOKENS[phone]


def order(h=None, kg=100, key=KEY, crop="tomato", grade="B"):
    return client.post("/api/v1/orders", json={"crop": crop, "grade": grade, "kg": kg},
                       headers={**(h or login(BUYER)), "Idempotency-Key": key})


def test_rounding_is_half_up_in_integers():
    assert rhu(1, 500) == 1 and rhu(333, 4100) == 1365 and rhu(1000, 4100) == 4100 and rhu(0, 4100) == 0


def test_order_splits_to_the_poisha_and_ledger_sums_to_zero():
    stock()
    r = order(kg=33.333)  # odd grams force real rounding
    assert r.status_code == 201, r.text
    o = r.json()
    sp = o["split"]
    assert sp["farmersPoisha"] + sp["hubPoisha"] + sp["deliveryPoisha"] + sp["platformPoisha"] == sp["totalPoisha"]
    assert sp["platformPoisha"] >= 0 and o["kg"] == 33.333 and o["price"] == 41 and o["farmerPrice"] == 35
    assert o["deliveryFee"] == sp["deliveryPoisha"] / 100  # the headline fee matches the locked split, not a stale 0
    assert round(sum(p["kg"] for p in o["pool"]), 3) == 33.333
    assert max(p["kg"] for p in o["pool"]) <= 33.333 * 0.5 + 0.001  # no farmer above half the order
    with app_db.SessionLocal() as s:
        entries = s.scalars(select(LedgerEntry)).all()
        assert sum(e.amount_poisha for e in entries) == 0 and {e.txn_id for e in entries} == {o["id"]}
        assert [e.amount_poisha for e in entries if e.account.startswith("buyer:")] == [-sp["totalPoisha"]]
        assert sum(a.weight_g for a in s.scalars(select(OrderAllocation))) == 33333


def test_order_moves_lots_and_puts_the_rest_of_a_split_lot_back():
    stock()
    o = order(kg=100).json()
    with app_db.SessionLocal() as s:
        taken = {a.lot_id for a in s.scalars(select(OrderAllocation))}
        assert {l.state for l in s.scalars(select(Lot)) if l.id in taken} == {"allocated"}
        assert sum(l.weight_g for l in s.scalars(select(Lot)) if l.state == "listed") == 140_000  # 240 - 100 kg
        assert all(l.parent_lot_id for l in s.scalars(select(Lot)) if l.id not in {f"L-9{n:03d}" for n in range(1, 5)})
    assert o["state"] == "placed" and [t["label"] for t in o["timeline"]][0] == "Order placed"


def test_timeline_marks_the_last_step_current_so_the_live_tracker_pulses():
    stock()
    o = order(kg=100).json()
    assert [t.get("current", False) for t in o["timeline"]] == [False, True]


def test_delivery_carries_a_real_clock_time_so_the_last_event_is_not_blank():
    stock()
    o = order(kg=100).json()
    assert o["deliveredAt"] is None
    r = client.post(f"/api/v1/orders/{o['id']}/deliver", headers=login(BUYER))
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["state"] == "delivered"
    assert re.fullmatch(r"(1[0-2]|[1-9]):[0-5][0-9] (AM|PM)", d["deliveredAt"]), d["deliveredAt"]


def test_same_key_returns_same_order_and_takes_stock_once():
    stock()
    first = order()
    again = order()
    assert (first.status_code, again.status_code) == (201, 200) and again.json() == first.json()
    with app_db.SessionLocal() as s:
        assert s.scalar(select(func.count()).select_from(Order)) == 1
        assert {x.order_id for x in s.scalars(select(OrderAllocation))} == {first.json()["id"]}
    assert order(key="order-key-0002").status_code == 201  # a new key is a new order


def test_insufficient_supply_is_409_with_available_kg_and_changes_nothing():
    stock()
    r = order(kg=500)
    assert r.status_code == 409 and r.json()["error"] == {"code": "insufficient_supply", "message": "not enough fresh stock",
                                                         "details": {"availableKg": 240.0}}
    assert not rows(Order) and not rows(LedgerEntry)


def test_stale_lots_do_not_count_as_supply():
    stock(age_h=49)  # tomato stays fresh 48 h
    assert order(kg=10).json()["error"]["details"] == {"availableKg": 0.0}


def test_over_capacity_is_409_before_any_pooling():
    r = order(kg=1000.5)
    assert r.status_code == 409 and r.json()["error"]["code"] == "over_capacity"


def test_price_changed_when_locked_lots_leave_the_platform_a_loss():
    stock(price=9900)  # locked long ago at 99/kg; today's buyer price is 41
    r = order(kg=10)
    assert r.status_code == 409 and r.json()["error"] == {"code": "price_changed", "message": "price moved",
                                                         "details": {"price": 41.0}}
    assert not rows(Order)


def test_idempotency_key_and_body_are_validated():
    stock()
    h = login(BUYER)
    assert client.post("/api/v1/orders", json={"crop": "tomato", "grade": "B", "kg": 10}, headers=h).status_code == 422
    assert order(h, key="short").status_code == 422 and order(h, key="k" * 65).status_code == 422
    for bad in (0, -5):
        assert order(h, kg=bad).status_code == 422
    assert order(h, grade="Z").status_code == 422
    assert order(h, crop="durian").json()["error"]["code"] == "unknown_crop"


def test_only_buyers_place_orders():
    stock()
    assert client.post("/api/v1/orders", json={"crop": "tomato", "grade": "B", "kg": 10},
                       headers={"Idempotency-Key": KEY}).status_code == 401
    for phone in (FARMER, AGENT1, ADMIN):
        assert order(login(phone)).status_code == 403


def test_a_buyer_reads_only_their_own_order_and_admin_reads_all():
    stock()
    oid = order().json()["id"]
    with app_db.SessionLocal() as s:
        u = User(phone=BUYER2, role="buyer")
        s.add(u)
        s.flush()
        s.add(Buyer(id="B-2", user_id=u.id, business_name="Other", address="x", lat=23.8, lng=90.4))
        s.commit()
    assert client.get(f"/api/v1/orders/{oid}", headers=login(BUYER)).json()["id"] == oid
    assert client.get(f"/api/v1/orders/{oid}", headers=login(ADMIN)).status_code == 200
    assert client.get(f"/api/v1/orders/{oid}", headers=login(BUYER2)).status_code == 404
    assert client.get("/api/v1/orders/ORD-0", headers=login(BUYER)).status_code == 404
    # the same key from another buyer is a different order, never the first buyer's
    assert order(login(BUYER2)).status_code == 201 and order(login(BUYER2)).json()["id"] != oid


def test_grams_of_rounds_half_up_not_half_even():
    from app.orders.service import grams_of
    assert grams_of(1.0005) == 1001  # 1000.5 g: half-up -> 1001, half-even -> 1000
    assert grams_of(1.0025) == 1003  # 1002.5 g: half-up -> 1003, half-even -> 1002
    assert grams_of(0.0005) == 1  # 0.5 g: half-up -> 1; half-even -> 0 would raise invalid_kg
