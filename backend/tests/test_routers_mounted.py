from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

ADMIN = [("post", "/api/v1/admin/forecasts/run"), ("get", "/api/v1/admin/market/metrics"),
         ("post", "/api/v1/admin/runs/plan"), ("get", "/api/v1/admin/models/metrics")]


def test_admin_market_and_logistics_routes_exist_and_need_a_login():
    for method, path in ADMIN:
        r = getattr(client, method)(path)
        assert r.status_code in (401, 403), (path, r.status_code)


def test_public_forecast_route_is_mounted():
    assert client.get("/api/v1/market/forecasts").status_code != 404
