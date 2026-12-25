from datetime import date, timedelta

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import db, identity
from app.errors import ApiError, api_error_handler
from app.market.forecast_job import compute_advice, forecast_series, run_all_forecasts
from app.market.router import router as market_router
from app.models import Forecast, MarketPrice


def _make_app() -> FastAPI:
    app = FastAPI()
    app.add_exception_handler(ApiError, api_error_handler)
    app.include_router(identity.router)
    app.include_router(market_router)
    return app


def _login(client: TestClient, phone: str) -> str:
    code = client.post("/api/v1/auth/otp/request", json={"phone": phone}).json()["demoCode"]
    return client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": code}).json()["token"]


def _seed_dam_history(s, market_id: str, crop_id: str, end_date: date, days: int) -> None:
    start = end_date - timedelta(days=days - 1)
    weekly = [0, 120, 260, 180, -80, -220, -140]
    for i in range(days):
        d = start + timedelta(days=i)
        p = 4000 + 12 * i + weekly[i % 7]
        s.add(MarketPrice(market_id=market_id, crop_id=crop_id, date=d, wholesale_poisha=int(p), source="dam"))
    s.commit()


def test_forecast_job_writes_lgbm_rows_idempotently():
    run_d = date(2026, 12, 12)
    with db.SessionLocal() as s:
        _seed_dam_history(s, "manikganj", "tomato", run_d, days=160)
        r1 = forecast_series(s, "manikganj", "tomato", run_date=run_d)
        r2 = forecast_series(s, "manikganj", "tomato", run_date=run_d)
        rows = s.query(Forecast).filter_by(market_id="manikganj", crop_id="tomato", run_date=run_d).all()

    assert r1["model"] == "lgbm" and r1["stale"] is False and r1["rows_written"] == 7
    assert r2["rows_written"] == 7
    assert len(rows) == 7
    for row in rows:
        assert row.low_poisha <= row.price_poisha <= row.high_poisha
        assert 1 <= row.horizon <= 7


def test_stale_dam_data_falls_back_to_seasonal_naive():
    latest = date(2026, 12, 1)
    run_d = date(2026, 12, 12)  # 11 days stale (> MAX_STALE_DAYS=3)
    with db.SessionLocal() as s:
        _seed_dam_history(s, "manikganj", "tomato", latest, days=120)
        res = forecast_series(s, "manikganj", "tomato", run_date=run_d)
    assert res["stale"] is True
    assert res["stale_days"] == 11
    assert res["model"] == "seasonal_naive"
    assert res["fallback_reason"] == "stale_data_11d"
    assert res["rows_written"] == 7


def test_short_history_falls_back_cleanly():
    run_d = date(2026, 12, 12)
    with db.SessionLocal() as s:
        _seed_dam_history(s, "manikganj", "mango", run_d, days=14)
        res = forecast_series(s, "manikganj", "mango", run_date=run_d)
    assert res["model"] == "last_value"  # too short to show a weekly pattern
    assert res["fallback_reason"] == "short_history_14d"
    assert res["rows_written"] == 7


def test_forecast_fills_long_gaps_forward_without_splicing_weekdays():
    run_d = date(2026, 12, 12)
    weekly = [0, 120, 260, 180, -80, -220, -140]
    start = run_d - timedelta(days=59)
    with db.SessionLocal() as s:
        for i in range(60):
            if 53 <= i <= 57:  # 5-day gap > MAX_GAP_DAYS, so fill_gaps leaves NaNs the job must fill
                continue
            s.add(MarketPrice(market_id="manikganj", crop_id="tomato", date=start + timedelta(days=i),
                              wholesale_poisha=4000 + weekly[i % 7], source="dam"))
        s.commit()
        res = forecast_series(s, "manikganj", "tomato", run_date=run_d)
        rows = {r.horizon: r for r in s.query(Forecast).filter_by(
            market_id="manikganj", crop_id="tomato", run_date=run_d).all()}
    assert res["model"] == "seasonal_naive" and res["fallback_reason"] == "long_price_gap"
    assert res["rows_written"] == 7 and len(rows) == 7
    # Days 53-57 carry forward from day 52; lag 7 must stay on the same weekday, not a spliced one.
    p52, p58, p59 = (4000 + weekly[i % 7] for i in (52, 58, 59))
    expected = {1: p52, 2: p52, 3: p52, 4: p52, 5: p52, 6: p58, 7: p59}
    for h, want in expected.items():
        assert rows[h].price_poisha == want, (h, rows[h].price_poisha, want)
        assert rows[h].low_poisha <= rows[h].price_poisha <= rows[h].high_poisha


def test_advice_rule_respects_crop_freshness_window():
    forecasts = [
        {"horizon": 1, "price_poisha": 4050, "low_poisha": 3950, "high_poisha": 4150},
        {"horizon": 2, "price_poisha": 4080, "low_poisha": 3960, "high_poisha": 4200},
        {"horizon": 5, "price_poisha": 4600, "low_poisha": 4300, "high_poisha": 4900},
    ]
    # Tomato freshness_hours=48 -> only considers h=1..2 (max +80 poisha < +3% / 120 poisha) -> sell
    assert compute_advice(4000, forecasts, freshness_hours=48)["advice"] == "sell"
    # Apple freshness_hours=168 -> considers h=1..7 -> h=5 is +600 poisha -> hold
    adv_apple = compute_advice(4000, forecasts, freshness_hours=168)
    assert adv_apple["advice"] == "hold" and adv_apple["best_horizon"] == 5


def test_market_router_endpoints_and_role_guard():
    app = _make_app()
    client = TestClient(app)
    run_d = date.today()
    with db.SessionLocal() as s:
        _seed_dam_history(s, "manikganj", "tomato", run_d, days=60)
        run_all_forecasts(s, run_date=run_d)

    # Public GET forecast + advice
    r = client.get("/api/v1/market/forecasts", params={"crop_id": "tomato", "market_id": "manikganj"})
    assert r.status_code == 200
    body = r.json()
    assert len(body["forecasts"]) == 7 and body["stale"] is False and body["advice"]["advice"] in ("sell", "hold")

    # Role guard blocks farmer on admin forecast trigger & metrics
    farmer_tok = _login(client, "+8801711000101")
    assert client.post("/api/v1/admin/forecasts/run", headers={"Authorization": f"Bearer {farmer_tok}"}).status_code == 403

    admin_tok = _login(client, "+8801700000001")
    m = client.get("/api/v1/admin/market/metrics", headers={"Authorization": f"Bearer {admin_tok}"})
    assert m.status_code == 200 and m.json()["seriesCount"] == 1
