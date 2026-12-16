"""Dec 17: the market and logistics routers are mounted on the REAL app, and importing them needs no ML packages.

Older tests build a tiny FastAPI app per file, so they passed while the real app answered 404.
"""
import os
import subprocess
import sys
from pathlib import Path

from tests.test_lots import ADMIN, AGENT1, client, hdr  # noqa: F401 (client is the real app.main.app)

BACKEND = Path(__file__).resolve().parents[1]


def test_market_forecast_route_is_mounted_and_public():
    r = client.get("/api/v1/market/forecasts", params={"crop_id": "tomato"})
    assert r.status_code == 200  # no forecasts yet is fine: empty list, not a 404
    assert r.json()["forecasts"] == []


def test_admin_routes_are_mounted_and_need_a_token():
    # 401 (not 404) proves the route exists and the guard runs
    for method, path in [("post", "/api/v1/admin/forecasts/run"), ("get", "/api/v1/admin/market/metrics"),
                         ("post", "/api/v1/admin/runs/plan"), ("get", "/api/v1/admin/models/metrics")]:
        assert getattr(client, method)(path).status_code == 401, path


def test_admin_models_metrics_works_for_admin():
    r = client.get("/api/v1/admin/models/metrics", headers=hdr(ADMIN))
    assert r.status_code == 200 and set(r.json()) == {"forecast", "routing"}


def test_app_imports_without_numpy_pandas_lightgbm():
    """Render installs only requirements.txt. A top-level pandas import would crash the whole API at boot."""
    code = ("import sys; sys.modules['numpy']=sys.modules['pandas']=sys.modules['lightgbm']=None; "
            "import app.main; print('boot ok')")
    env = {**os.environ, "DATABASE_URL": "sqlite://", "JWT_SECRET": "t" * 40}
    out = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert out.returncode == 0 and "boot ok" in out.stdout, out.stderr[-500:]
