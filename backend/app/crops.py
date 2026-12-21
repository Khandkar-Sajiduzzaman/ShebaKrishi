"""Public crop screen: fair price, paikar offer, Dhaka price, advice, history and forecast (architecture.md section 6)."""
from datetime import timedelta

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import clock, pricing
from .deps import get_db
from .errors import ApiError
from .market.forecast_job import compute_advice
from .models import Crop, Forecast, Hub, MarketPrice

router = APIRouter(prefix="/api/v1/crops", tags=["crops"])
NO_FORECAST_DAYS = 7  # architecture.md section 6
DHAKA_MARKET = "dhaka"  # reference market id used by the DAM import


def _series(db: Session, market: str, crop: str) -> list[MarketPrice]:
    """Newest 7 days, oldest first; a manual correction beats the DAM row of the same day."""
    rows = db.scalars(select(MarketPrice).where(MarketPrice.market_id == market, MarketPrice.crop_id == crop)
                      .order_by(MarketPrice.date.desc(), MarketPrice.source.desc()).limit(30))
    by_day: dict = {}
    for r in rows:
        by_day.setdefault(r.date, r)
    return [by_day[d] for d in sorted(by_day)[-7:]]


@router.get("")
def list_crops(response: Response, hub: str = Query("H-1", max_length=16), db: Session = Depends(get_db)):
    h = db.get(Hub, hub)
    if not h:
        raise ApiError(404, "hub_not_found")
    response.headers["Cache-Control"] = "public, max-age=3600"
    today = clock.today()
    out = []
    for c in db.scalars(select(Crop).order_by(Crop.id)):
        hist = _series(db, h.district_market_id, c.id)
        fair = hist[-1] if hist else None
        dhaka = _series(db, DHAKA_MARKET, c.id)
        run = db.scalar(select(Forecast.run_date).where(Forecast.market_id == h.district_market_id,
                                                        Forecast.crop_id == c.id).order_by(Forecast.run_date.desc()).limit(1))
        fc = list(db.scalars(select(Forecast).where(
            Forecast.market_id == h.district_market_id, Forecast.crop_id == c.id, Forecast.run_date == run)
            .order_by(Forecast.horizon))) if run else []
        if fair and today - fair.date > timedelta(days=NO_FORECAST_DAYS):
            fc = []  # prices this old make any forecast misleading
        paikar = pricing.paikar_poisha(db, h.id, c.id, today)
        # same rule as the market screen, so the two never disagree, and it respects the crop's freshness window
        advice = None if not (fair and fc) else compute_advice(fair.wholesale_poisha, fc, c.freshness_hours)["advice"]
        out.append({
            "id": c.id, "en": c.name_en, "bn": c.name_bn, "color": c.color,
            "fairPrice": fair and fair.wholesale_poisha / 100,
            "paikarOffer": paikar and paikar / 100,
            "dhakaWholesale": dhaka[-1].wholesale_poisha / 100 if dhaka else None,
            "advice": advice,
            "history": [{"day": r.date.isoformat(), "actual": r.wholesale_poisha / 100} for r in hist],
            "forecast": [{"day": f.target_date.isoformat(), "forecast": f.price_poisha / 100,
                          "low": f.low_poisha / 100, "high": f.high_poisha / 100} for f in fc],
            "priceDate": fair and fair.date.isoformat(),
            "forecastModel": fc[0].model if fc else None,
            "stale": not fair or today - fair.date > timedelta(days=pricing.MAX_AGE_DAYS)})
    return out
