"""Dec 17: GET /market/forecasts also returns the exact chart shape the farmer screen draws.

The contract is the mock file frontend/src/mock/crops.json. If the mock or this endpoint drifts, these tests fail.
"""
import json
import re
from datetime import timedelta
from pathlib import Path

from app import clock
from app import db as app_db
from app.market.forecast_job import run_all_forecasts
from app.market.router import MONTHS
from app.models import MarketPrice
from tests.test_lots import client

FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "src"
DAY = re.compile(r"^[A-Z][a-z]{2} \d{1,2}$")  # "Dec 3"
OLD_KEYS = {"marketId", "cropId", "runDate", "latestDamDate", "stale", "todayWholesalePoisha", "advice", "forecasts"}


def mock_tomato():
    crops = json.loads((FRONTEND / "mock" / "crops.json").read_text(encoding="utf-8"))
    return next(c for c in crops if c["id"] == "tomato")


def seed_prices(crop="tomato", days=14):
    """14 days of DAM-style prices ending today; short history, so the job uses the seasonal-naive fallback (fast)."""
    today = clock.today()
    with app_db.SessionLocal() as s:
        for i in range(days):
            s.add(MarketPrice(market_id="manikganj", crop_id=crop, date=today - timedelta(days=days - 1 - i),
                              wholesale_poisha=3500 + 20 * i + (i % 7) * 30, source="dam"))
        s.commit()
        run_all_forecasts(s, run_date=today)
    return today


def get(crop="tomato"):
    r = client.get("/api/v1/market/forecasts", params={"crop_id": crop, "market_id": "manikganj"})
    assert r.status_code == 200
    return r.json()


def test_chart_keys_and_types_match_the_mock():
    seed_prices()
    body, mock = get(), mock_tomato()
    assert set(body["history"][0]) == set(mock["history"][0]) == {"day", "actual"}
    assert set(body["forecast"][0]) == set(mock["forecast"][0]) == {"day", "forecast", "low", "high"}
    assert len(body["history"]) == len(mock["history"]) == 7
    assert len(body["forecast"]) == len(mock["forecast"]) == 7
    for row in body["history"] + body["forecast"] + mock["history"] + mock["forecast"]:
        assert DAY.match(row["day"]), row
        assert all(isinstance(v, (int, float)) for k, v in row.items() if k != "day")


def test_chart_values_are_taka_in_date_order():
    today = seed_prices()
    body = get()
    # last stored price: 3500 + 20*13 + (13 % 7) * 30 = 3940 poisha = 39.4 taka
    assert body["history"][-1] == {"day": f"{MONTHS[today.month - 1]} {today.day}", "actual": 39.4}
    first_day = today + timedelta(days=1)
    assert body["forecast"][0]["day"] == f"{MONTHS[first_day.month - 1]} {first_day.day}"
    for f in body["forecast"]:
        assert f["low"] <= f["forecast"] <= f["high"]
    assert [f["forecast"] * 100 for f in body["forecast"]] == [x["pricePoisha"] for x in body["forecasts"]]


def test_old_keys_are_still_there():
    seed_prices()
    body = get()
    assert OLD_KEYS <= set(body) and set(body) - OLD_KEYS == {"history", "forecast"}
    assert set(body["forecasts"][0]) == {"horizon", "targetDate", "pricePoisha", "lowPoisha", "highPoisha",
                                         "model", "modelVersion"}


def test_no_data_gives_empty_chart_not_an_error():
    body = get("papaya")
    assert body["history"] == [] and body["forecast"] == []


def test_month_names_match_the_frontend_translation_table():
    """i18n.jsx bnMonths looks months up by these exact English keys."""
    text = (FRONTEND / "i18n.jsx").read_text(encoding="utf-8")
    block = re.search(r"const bnMonths = \{(.*?)\};", text, re.S).group(1)
    assert tuple(re.findall(r"(\w{3}):", block)) == MONTHS
