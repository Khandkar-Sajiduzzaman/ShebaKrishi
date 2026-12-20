"""DEMO ONLY: fill a fresh database with SYNTHETIC DAM-style prices, then run the forecast job.

The normal seed adds no prices, so the farmer chart is empty. DAM has no papaya or apple feed at all,
so no import can fill all four crops. These numbers are invented (a fixed base price, a weekly wiggle,
a small trend, a little noise). They are NOT market data. Never show them as real.

Run (from backend/, after the normal seed):  python -m app.market.demo_seed

shortcut: rows are written with source="dam" because the table only allows "dam" or "manual" and the
forecast job only reads "dam". A "demo" source value needs a models.py change (P1). Until then this
module refuses to run when ENV=production and never touches a (market, crop) pair that already has rows.
"""
from __future__ import annotations

import random
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import clock
from app.config import settings
from app.db import SessionLocal
from app.models import Crop, Forecast, Hub, MarketPrice

HISTORY_DAYS = 120  # LightGBM needs 45 days; the accuracy check on Dec 20 needs 97 or more
DHAKA = "dhaka"  # crops.py shows the Dhaka price beside the hub price
DHAKA_DAYS = 14
BASE_POISHA = {"tomato": 3800, "mango": 7800, "papaya": 4200, "apple": 16000}  # about the mock screen numbers
WEEK = (0.00, 0.03, 0.06, 0.04, -0.02, -0.05, -0.03)  # share of base price, by weekday


def _price(rng: random.Random, base: int, i: int, n: int) -> int:
    trend = 0.0015 * (i - n)  # about -18 percent at the start, ending at the base price
    return round(base * (1 + trend + WEEK[i % 7] + rng.uniform(-0.015, 0.015)))


def seed_prices(db: Session, market_id: str, crop_id: str, today: date, days: int, factor: float = 1.0) -> int:
    """Add `days` days of prices ending today. A pair that already has any row is left alone. Returns rows added."""
    if db.scalar(select(func.count()).select_from(MarketPrice).where(
            MarketPrice.market_id == market_id, MarketPrice.crop_id == crop_id)):
        return 0
    rng = random.Random(f"{market_id}/{crop_id}")  # same numbers on every machine
    for i in range(days):
        wholesale = round(_price(rng, BASE_POISHA[crop_id], i, days) * factor)
        db.add(MarketPrice(market_id=market_id, crop_id=crop_id, date=today - timedelta(days=days - 1 - i),
                           wholesale_poisha=wholesale, retail_poisha=round(wholesale * 1.2), source="dam"))
    db.commit()
    return days


def seed_demo_prices(db: Session, today: date | None = None, days: int = HISTORY_DAYS) -> int:
    """Hub markets get the full history; Dhaka gets two weeks (it is only the comparison price)."""
    today = today or clock.today()
    crops = db.scalars(select(Crop.id).where(Crop.id.in_(BASE_POISHA))).all()
    markets = db.scalars(select(Hub.district_market_id).distinct()).all()
    added = sum(seed_prices(db, m, c, today, days) for m in markets for c in crops)
    return added + sum(seed_prices(db, DHAKA, c, today, DHAKA_DAYS, factor=1.35) for c in crops)


def hub_price_report(db: Session) -> list[dict]:
    """Per hub: which market it reads and how many price rows that market has."""
    return [{"hub": h.id, "market": h.district_market_id,
             "priceRows": db.scalar(select(func.count()).select_from(MarketPrice).where(
                 MarketPrice.market_id == h.district_market_id))}
            for h in db.scalars(select(Hub).order_by(Hub.id))]


def main() -> None:
    if settings.env == "production":
        raise SystemExit("refused: demo_seed writes synthetic prices and must not run when ENV=production")
    from app.market.forecast_job import run_all_forecasts  # needs pandas and lightgbm (pip install -r ../ml/requirements.txt)

    with SessionLocal() as db:
        print(f"SYNTHETIC demo prices added: {seed_demo_prices(db)} rows (not market data)")
        for r in run_all_forecasts(db):
            print(f"  {r['market_id']}/{r['crop_id']}: model={r['model']} fallback={r['fallback_reason']} "
                  f"lgbm_mape={r['lgbm_mape']} naive_mape={r['baseline_mape']}")
        for h in hub_price_report(db):
            print(f"  hub {h['hub']} reads {h['market']}: {h['priceRows']} price rows")
        print("forecast rows:", db.scalar(select(func.count()).select_from(Forecast)))


if __name__ == "__main__":
    main()
