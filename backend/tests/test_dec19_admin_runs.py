"""Dec 19: GET /api/v1/admin/runs gives the admin dashboard its runs list, with the mock's keys."""
import json
from pathlib import Path

from app import db
from app.models import DeliveryRun, Lot, Order, OrderAllocation
from tests.test_lots import ADMIN, AGENT1, client, hdr

MOCK = json.loads((Path(__file__).parents[2] / "frontend/src/demo/admin.json").read_text(encoding="utf-8"))
URL = "/api/v1/admin/runs"


def plan_one_run(admin):
    with db.SessionLocal() as s:
        s.add_all([
            Lot(id="L-1042", client_lot_id="c1", hub_id="H-1", farmer_id="F-101", crop_id="tomato",
                weight_g=110_000, state="allocated", grade="A", farmer_price_poisha=4000),
            Lot(id="L-2207", client_lot_id="c2", hub_id="H-2", farmer_id="F-117", crop_id="tomato",
                weight_g=90_000, state="allocated", grade="A", farmer_price_poisha=4000),
            Order(id="ORD-2291", buyer_id="B-1", crop_id="tomato", grade="A", weight_g=200_000,
                  buyer_price_poisha=4600, farmer_price_poisha=4000, delivery_fee_poisha=200,
                  state="placed", idempotency_key="k1"),
        ])
        s.flush()
        s.add_all([OrderAllocation(order_id="ORD-2291", lot_id="L-1042", weight_g=110_000),
                   OrderAllocation(order_id="ORD-2291", lot_id="L-2207", weight_g=90_000)])
        s.commit()
    assert client.post("/api/v1/admin/runs/plan", json={}, headers=admin).status_code == 200


def test_only_an_admin_can_read_runs():
    assert client.get(URL).status_code == 401
    r = client.get(URL, headers=hdr(AGENT1))  # a hub agent token
    assert r.status_code == 403
    assert client.get(URL, headers=hdr(ADMIN)).json() == {"runs": [], "count": 0}  # admin: OK, nothing planned yet


def test_a_planned_run_has_exactly_the_mock_keys_and_real_values():
    admin = hdr(ADMIN)  # one login per phone: a second OTP request within a minute is rate limited
    plan_one_run(admin)
    body = client.get(URL, headers=admin).json()
    assert body["count"] == 1
    run = body["runs"][0]
    assert set(run) == set(MOCK["runs"][0])  # id, hubs, drops, kg, status
    assert isinstance(run["kg"], (int, float)) and isinstance(run["drops"], int)
    assert run["id"].startswith("RUN-") and run["hubs"] == "Saturia, Singair"
    assert (run["drops"], run["kg"], run["status"]) == (1, 200, "Planned")


def test_status_words_match_the_dashboard_and_ids_sort_as_numbers():
    with db.SessionLocal() as s:
        for rid, state in (("RUN-99", "planned"), ("RUN-100", "loading"), ("RUN-101", "on_the_way"), ("RUN-9", "delivered")):
            s.add(DeliveryRun(id=rid, state=state, planned_km=10, baseline_km=20))
        s.commit()
    runs = client.get(URL, headers=hdr(ADMIN)).json()["runs"]
    assert [r["id"] for r in runs] == ["RUN-101", "RUN-100", "RUN-99", "RUN-9"]  # strings would put RUN-99 first
    assert [r["status"] for r in runs] == ["On the way", "Loading", "Planned", "Delivered"]
    assert {r["status"] for r in runs} - {"Planned"} <= {r["status"] for r in MOCK["runs"]}  # only "Planned" is new
