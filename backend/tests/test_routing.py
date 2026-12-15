from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import db, identity
from app.errors import ApiError, api_error_handler
from app.logistics.router import router as logistics_router
from app.logistics.routing import (
    OrderDeliverySpec,
    PickupSpec,
    haversine_km,
    plan_delivery_runs,
    road_km,
    solve_routes,
)
from app.models import AuditLog, DeliveryRun, Lot, Order, OrderAllocation, Stop


def _make_app() -> FastAPI:
    app = FastAPI()
    app.add_exception_handler(ApiError, api_error_handler)
    app.include_router(identity.router)
    app.include_router(logistics_router)
    return app


def _login(client: TestClient, phone: str) -> str:
    code = client.post("/api/v1/auth/otp/request", json={"phone": phone}).json()["demoCode"]
    return client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": code}).json()["token"]


def test_road_km_uses_1_3_haversine_factor():
    d_straight = haversine_km(23.937, 90.035, 23.794, 90.405)
    d_road = road_km(23.937, 90.035, 23.794, 90.405)
    assert abs(d_road - 1.3 * d_straight) < 1e-9
    assert 50.0 < d_road < 60.0


def test_solve_routes_saves_over_30_pct_and_orders_pickups_before_drop():
    spec = OrderDeliverySpec(
        order_id="ORD-2291",
        buyer_id="B-1",
        buyer_lat=23.794,
        buyer_lng=90.405,
        pickups=(
            PickupSpec(hub_id="H-1", lat=23.937, lng=90.035, weight_g=110_000),
            PickupSpec(hub_id="H-2", lat=23.815, lng=90.152, weight_g=90_000),
        ),
    )
    runs = solve_routes([spec])
    assert len(runs) == 1
    run = runs[0]
    assert run.planned_km < run.baseline_km
    assert run.saved_pct > 30.0
    kinds = [s.kind for s in run.stops]
    assert kinds == ["pickup", "pickup", "drop"]


def test_solve_routes_respects_van_capacity_and_splits_runs():
    o1 = OrderDeliverySpec(
        order_id="ORD-1",
        buyer_id="B-1",
        buyer_lat=23.794,
        buyer_lng=90.405,
        pickups=(PickupSpec(hub_id="H-1", lat=23.937, lng=90.035, weight_g=600_000),),
    )
    o2 = OrderDeliverySpec(
        order_id="ORD-2",
        buyer_id="B-1",
        buyer_lat=23.794,
        buyer_lng=90.405,
        pickups=(PickupSpec(hub_id="H-2", lat=23.815, lng=90.152, weight_g=600_000),),
    )
    runs = solve_routes([o1, o2], van_capacity_g=1_000_000)
    assert len(runs) == 2
    assert all(r.total_weight_g <= 1_000_000 for r in runs)


def test_plan_delivery_runs_persists_db_and_router_works():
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
        s.add_all([
            OrderAllocation(order_id="ORD-2291", lot_id="L-1042", weight_g=110_000),
            OrderAllocation(order_id="ORD-2291", lot_id="L-2207", weight_g=90_000),
        ])
        s.commit()

    app = _make_app()
    client = TestClient(app)
    buyer_tok = _login(client, "+8801700000004")
    assert client.post("/api/v1/admin/runs/plan", headers={"Authorization": f"Bearer {buyer_tok}"}).status_code == 403

    admin_tok = _login(client, "+8801700000001")
    r = client.post("/api/v1/admin/runs/plan", json={}, headers={"Authorization": f"Bearer {admin_tok}"})
    assert r.status_code == 200
    data = r.json()
    assert data["count"] == 1
    assert data["runs"][0]["savedPct"] > 30.0

    with db.SessionLocal() as s:
        assert s.query(DeliveryRun).count() == 1
        assert s.query(Stop).count() == 3
        assert s.get(Order, "ORD-2291").state == "scheduled"
        assert s.query(AuditLog).filter_by(action="plan_delivery_run").count() == 1

    m = client.get("/api/v1/admin/models/metrics", headers={"Authorization": f"Bearer {admin_tok}"})
    assert m.status_code == 200
    assert m.json()["routing"]["runCount"] == 1 and m.json()["routing"]["kmSavedPct"] > 30.0
