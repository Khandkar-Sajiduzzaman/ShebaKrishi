"""Dec 20: accuracy numbers come from stored data and say so when LightGBM does not beat seasonal-naive."""
from datetime import date, timedelta

from sqlalchemy import select

from app import db
from app.market.accuracy import realized_accuracy
from app.market.forecast_job import forecast_metrics_summary, forecast_series
from app.models import Forecast, MarketPrice
from tests.test_lots import ADMIN, client, hdr

D0 = date(2026, 11, 1)
TARGETS = [D0 + timedelta(days=14 + i) for i in range(7)]  # 7 target days; the day 7 earlier is always a base day


def store(s, forecast_poisha, model="lgbm"):
    """Actual price 4000 on base days and 4400 on the 7 target days; one stored forecast per target day."""
    for i in range(21):
        d = D0 + timedelta(days=i)
        s.add(MarketPrice(market_id="manikganj", crop_id="tomato", date=d,
                          wholesale_poisha=4400 if d in TARGETS else 4000, source="dam"))
    for t in TARGETS:
        s.add(Forecast(market_id="manikganj", crop_id="tomato", run_date=t - timedelta(days=1), target_date=t, horizon=1,
                       price_poisha=forecast_poisha, low_poisha=min(forecast_poisha, 3000),
                       high_poisha=max(forecast_poisha, 6000), model=model, model_version="t"))
    s.commit()


def test_empty_database_says_not_enough_data_instead_of_inventing_a_number():
    with db.SessionLocal() as s:
        assert realized_accuracy(s) == {"status": "not_enough_data_yet", "minPoints": 7, "models": {}}


def test_a_better_model_is_recomputed_from_stored_rows():
    with db.SessionLocal() as s:
        store(s, 4200)  # off by 200 of 4400 = 4.545 percent; "same as a week ago" (4000) is off by 9.091
        m = realized_accuracy(s)["models"]["lgbm"]
    assert m == {"points": 7, "mape": 4.545, "seasonalNaiveMape": 9.091, "lastValueMape": 1.299,
                 "beatsSeasonalNaive": True}  # last value is only wrong on the first target day: 9.091 / 7


def test_a_worse_model_is_reported_as_not_beating_the_baseline():
    with db.SessionLocal() as s:
        store(s, 5000)  # 13.636 percent
        m = realized_accuracy(s)["models"]["lgbm"]
    assert m["mape"] == 13.636 and m["seasonalNaiveMape"] == 9.091 and m["beatsSeasonalNaive"] is False


def test_fewer_than_seven_realized_points_gives_no_mape():
    with db.SessionLocal() as s:
        store(s, 4200)
        s.query(Forecast).filter(Forecast.target_date > TARGETS[2]).delete()
        s.commit()
        a = realized_accuracy(s)
    assert a["status"] == "not_enough_data_yet" and a["models"]["lgbm"]["points"] == 3
    assert a["models"]["lgbm"]["mape"] is None and a["models"]["lgbm"]["beatsSeasonalNaive"] is None


def test_summary_keeps_its_old_keys_and_adds_accuracy():
    with db.SessionLocal() as s:
        store(s, 4200)
        out = forecast_metrics_summary(s)
    assert {"latestRunDate", "seriesCount", "lgbmSeries", "fallbackSeries", "staleData"} <= set(out)
    assert out["accuracy"]["status"] == "ok"
    assert client.get("/api/v1/admin/market/metrics", headers=hdr(ADMIN)).json()["accuracy"]["models"]["lgbm"]["points"] == 7


def test_a_perfectly_weekly_series_cannot_be_beaten_and_the_job_says_so():
    """Prices repeat every 7 days, so 'same as a week ago' is exact (0 percent). LightGBM cannot win."""
    week = (3800, 3900, 4100, 4000, 3700, 3600, 3750)
    start = date(2026, 8, 1)
    with db.SessionLocal() as s:
        for i in range(120):
            s.add(MarketPrice(market_id="manikganj", crop_id="tomato", date=start + timedelta(days=i),
                              wholesale_poisha=week[i % 7], source="dam"))
        s.commit()
        r = forecast_series(s, "manikganj", "tomato", start + timedelta(days=119))
        models = set(s.scalars(select(Forecast.model)))
    assert r["baseline_mape"] == 0.0 and r["lgbm_mape"] > 0
    assert r["model"] == "seasonal_naive" and r["fallback_reason"] == "lgbm_did_not_beat_baseline"
    assert models == {"seasonal_naive"}  # the stored rows are honest about the model that made them


def test_job_run_a_week_ago_gets_scored_against_the_prices_that_arrived_since():
    from app.market.demo_seed import seed_demo_prices
    from app import clock
    with db.SessionLocal() as s:
        seed_demo_prices(s, days=60)
        assert realized_accuracy(s)["status"] == "not_enough_data_yet"
        forecast_series(s, "manikganj", "tomato", clock.today() - timedelta(days=7))  # targets are days -6 .. 0
        a = realized_accuracy(s)
    assert a["status"] == "ok" and a["models"]
    m = next(iter(a["models"].values()))
    assert m["points"] == 7 and m["mape"] is not None and m["seasonalNaiveMape"] is not None
