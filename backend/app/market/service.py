"""Public service interface for app/market.

Other backend modules (e.g. admin, crops, orders) should call these functions
instead of querying MarketPrice or Forecast tables directly.
"""
from __future__ import annotations

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import clock
from app.models import Crop, Forecast, MarketPrice

from .forecast_job import MAX_STALE_DAYS, compute_advice, forecast_metrics_summary


def get_latest_price(db: Session, market_id: str, crop_id: str) -> MarketPrice | None:
    """Return the most recent DAM MarketPrice row for (market_id, crop_id), or None."""
    return db.scalar(
        select(MarketPrice)
        .where(
            MarketPrice.market_id == market_id,
            MarketPrice.crop_id == crop_id,
            MarketPrice.source == "dam",
        )
        .order_by(MarketPrice.date.desc())
    )


def get_crop_forecast_and_advice(
    db: Session,
    crop_id: str,
    market_id: str = "manikganj",
    as_of: date | None = None,
) -> dict | None:
    """Return latest 7-day forecast points, staleness flag, and sell/hold advice for a crop."""
    crop = db.get(Crop, crop_id)
    if not crop:
        return None

    latest_price = get_latest_price(db, market_id, crop_id)
    today_poisha = latest_price.wholesale_poisha if latest_price else 0
    ref_date = as_of or clock.today()
    stale_days = (ref_date - latest_price.date).days if latest_price else None

    latest_run = db.scalar(
        select(Forecast.run_date)
        .where(Forecast.market_id == market_id, Forecast.crop_id == crop_id)
        .order_by(Forecast.run_date.desc())
    )
    rows = []
    if latest_run is not None:
        rows = db.scalars(
            select(Forecast)
            .where(
                Forecast.market_id == market_id,
                Forecast.crop_id == crop_id,
                Forecast.run_date == latest_run,
            )
            .order_by(Forecast.horizon)
        ).all()

    advice = compute_advice(today_poisha, rows, crop.freshness_hours) if rows and today_poisha else None
    return {
        "marketId": market_id,
        "cropId": crop_id,
        "runDate": latest_run.isoformat() if latest_run else None,
        "latestDamDate": latest_price.date.isoformat() if latest_price else None,
        "stale": stale_days is None or stale_days > MAX_STALE_DAYS,
        "todayWholesalePoisha": today_poisha or None,
        "advice": advice,
        "forecasts": [
            {
                "horizon": r.horizon,
                "targetDate": r.target_date.isoformat(),
                "pricePoisha": r.price_poisha,
                "lowPoisha": r.low_poisha,
                "highPoisha": r.high_poisha,
                "model": r.model,
                "modelVersion": r.model_version,
            }
            for r in rows
        ],
    }


def get_market_metrics(db: Session) -> dict:
    """Return forecast coverage, model mix, and DAM staleness summary for admin."""
    return forecast_metrics_summary(db)
