"""Dec 18: one command gives a fresh database a chart for all four crops, and every hub finds prices."""
import pytest
from sqlalchemy import func, select

from app import clock
from app import db as app_db
from app.config import settings
from app.market import demo_seed
from app.market.demo_seed import hub_price_report, seed_demo_prices
from app.market.forecast_job import run_all_forecasts
from app.models import Forecast, MarketPrice
from tests.test_lots import client

CROPS = ["apple", "mango", "papaya", "tomato"]


def count(db, model):
    return db.scalar(select(func.count()).select_from(model))


def test_fresh_seed_gives_hubs_no_prices_then_demo_seed_gives_every_hub_rows():
    with app_db.SessionLocal() as s:
        assert [h["priceRows"] for h in hub_price_report(s)] == [0, 0]  # the problem: empty charts
        seed_demo_prices(s)
        report = hub_price_report(s)
    print(report)  # pytest -s shows the per-hub report
    assert [(h["hub"], h["market"]) for h in report] == [("H-1", "manikganj"), ("H-2", "manikganj")]
    assert all(h["priceRows"] == 4 * 120 for h in report)  # 4 crops x 120 days, per hub


def test_second_run_adds_nothing_and_real_rows_are_never_mixed_with_demo_rows():
    with app_db.SessionLocal() as s:
        s.add(MarketPrice(market_id="manikganj", crop_id="tomato", date=clock.today(), wholesale_poisha=4100, source="dam"))
        s.commit()
        first = seed_demo_prices(s)
        assert first == 3 * 120 + 4 * 14  # tomato at manikganj kept as it was; Dhaka gets two weeks per crop
        assert s.scalar(select(func.count()).select_from(MarketPrice).where(
            MarketPrice.market_id == "manikganj", MarketPrice.crop_id == "tomato")) == 1
        assert seed_demo_prices(s) == 0


def test_demo_prices_are_the_same_on_every_run():
    with app_db.SessionLocal() as s:
        seed_demo_prices(s)
        a = s.scalars(select(MarketPrice.wholesale_poisha).where(MarketPrice.crop_id == "mango").order_by(
            MarketPrice.market_id, MarketPrice.date)).all()
        s.query(MarketPrice).delete()
        s.commit()
        seed_demo_prices(s)
        b = s.scalars(select(MarketPrice.wholesale_poisha).where(MarketPrice.crop_id == "mango").order_by(
            MarketPrice.market_id, MarketPrice.date)).all()
    assert a == b and len(a) == 120 + 14


def test_refuses_to_run_in_production(monkeypatch):
    monkeypatch.setattr(settings, "env", "production")
    with pytest.raises(SystemExit, match="refused"):
        demo_seed.main()
    with app_db.SessionLocal() as s:
        assert count(s, MarketPrice) == 0


def test_after_demo_seed_and_forecast_job_every_crop_has_a_chart():
    with app_db.SessionLocal() as s:
        seed_demo_prices(s, days=60)  # 60 days keeps the LightGBM check short; the real command uses 120
        results = run_all_forecasts(s)
        assert count(s, Forecast) == 7 * 8  # 8 series (4 crops x manikganj and dhaka) x 7 days
    by_series = {(r["market_id"], r["crop_id"]): r for r in results}
    for crop in CROPS:  # an honest model name and reason for every crop, whichever model won
        r = by_series[("manikganj", crop)]
        assert r["model"] in ("lgbm", "seasonal_naive") and r["stale"] is False
        assert (r["model"] == "lgbm") == (r["fallback_reason"] is None)
    for hub in ("H-1", "H-2"):
        crops = client.get("/api/v1/crops", params={"hub": hub}).json()
        assert sorted(c["id"] for c in crops) == CROPS
        for c in crops:
            assert len(c["history"]) == 7 and len(c["forecast"]) == 7, (hub, c["id"])
    for crop in CROPS:  # the new chart-shaped endpoint agrees
        body = client.get("/api/v1/market/forecasts", params={"crop_id": crop}).json()
        assert len(body["history"]) == 7 and len(body["forecast"]) == 7 and body["stale"] is False
