"""How wrong were the forecasts we stored, once the real price arrived?

Everything here is recomputed from the database on each call: stored Forecast rows are joined to the
DAM price on their target_date. No constant, no MAPE copied from a slide. LightGBM is never imported,
so the admin endpoint stays cheap and works on the Render image (which has no ML packages).

MAPE = mean absolute percentage error = average of |forecast - actual| / actual, as a percent. Lower is better.
Two baselines on the SAME target days: seasonal-naive says "same price as 7 days before the target day", last-value says
"same price as on the day of the forecast". On real DAM prices last-value is much the harder one to beat.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Forecast, MarketPrice

MIN_POINTS = 7  # fewer realized forecasts than this and a MAPE says nothing


def _mape(pairs: list[tuple[float, float]]) -> float:
    return round(100 * sum(abs(f - a) / a for f, a in pairs) / len(pairs), 3)


def realized_accuracy(db: Session) -> dict:
    actual = {(p.market_id, p.crop_id, p.date): p.wholesale_poisha
              for p in db.scalars(select(MarketPrice).where(MarketPrice.source == "dam"))}
    forecast_pairs: dict[str, list[tuple[float, float]]] = defaultdict(list)
    baseline_pairs: dict[str, list[tuple[float, float]]] = defaultdict(list)
    last_pairs: dict[str, list[tuple[float, float]]] = defaultdict(list)
    for f in db.scalars(select(Forecast)):
        a = actual.get((f.market_id, f.crop_id, f.target_date))
        base = actual.get((f.market_id, f.crop_id, f.target_date - timedelta(days=7)))
        if not a or not base:  # target day not arrived yet, or no price a week before it
            continue
        forecast_pairs[f.model].append((f.price_poisha, a))
        baseline_pairs[f.model].append((base, a))
        # no price on the forecast day itself: the newest one in the 3 days before it (the job's own staleness limit)
        last = next((p for k in range(4) if (p := actual.get((f.market_id, f.crop_id, f.run_date - timedelta(days=k))))), None)
        if last:
            last_pairs[f.model].append((last, a))

    models = {}
    for model, pairs in sorted(forecast_pairs.items()):
        enough = len(pairs) >= MIN_POINTS
        mape, naive = (_mape(pairs), _mape(baseline_pairs[model])) if enough else (None, None)
        models[model] = {
            "points": len(pairs),
            "mape": mape,
            "seasonalNaiveMape": naive,
            # a seasonal_naive forecast IS the baseline, so "beating" it has no meaning
            "lastValueMape": _mape(last_pairs[model]) if len(last_pairs[model]) >= MIN_POINTS else None,
            "beatsSeasonalNaive": None if (not enough or model == "seasonal_naive") else mape < naive,
        }
    ready = any(m["mape"] is not None for m in models.values())
    return {
        "status": "ok" if ready else "not_enough_data_yet",
        "minPoints": MIN_POINTS,
        "models": models,
    }


if __name__ == "__main__":
    import json

    from app.db import SessionLocal

    with SessionLocal() as s:
        print(json.dumps(realized_accuracy(s), indent=2))
