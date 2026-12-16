"""Market forecast & admin metrics API routes (P2)."""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.deps import get_db, require_role
from app.errors import ApiError
from app.models import Crop, Forecast, MarketPrice, User

from .forecast_job import MAX_STALE_DAYS, compute_advice, forecast_metrics_summary, run_all_forecasts

router = APIRouter(prefix="/api/v1", tags=["market"])


class RunForecastsIn(BaseModel):
    runDate: date | None = None


@router.get("/market/forecasts")
def get_forecasts(
    crop_id: str = Query(..., min_length=1),
    market_id: str = Query("manikganj", min_length=1),
    db: Session = Depends(get_db),
):
    crop = db.get(Crop, crop_id)
    if not crop:
        raise ApiError(404, "crop_not_found")

    latest_run = db.scalar(
        select(func.max(Forecast.run_date)).where(
            Forecast.market_id == market_id, Forecast.crop_id == crop_id
        )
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

    latest_price = db.scalar(
        select(MarketPrice)
        .where(
            MarketPrice.market_id == market_id,
            MarketPrice.crop_id == crop_id,
            MarketPrice.source == "dam",
        )
        .order_by(MarketPrice.date.desc())
    )
    today_poisha = latest_price.wholesale_poisha if latest_price else 0
    stale_days = (date.today() - latest_price.date).days if latest_price else None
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


@router.post("/admin/forecasts/run")
def trigger_forecasts(
    body: RunForecastsIn | None = None,
    _: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    results = run_all_forecasts(db, run_date=body.runDate if body else None)
    return {"results": results, "count": len(results)}


@router.get("/admin/market/metrics")
def get_market_metrics(
    _: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return forecast_metrics_summary(db)
