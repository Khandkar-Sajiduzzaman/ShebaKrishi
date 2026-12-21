"""Daily forecast job, stale-data fallback, selling/hold advice rule, and admin metrics.

Reads MarketPrice (source='dam'), runs gap-filling and stale-data checks, trains/evaluates
LightGBM vs. seasonal-naive, and upserts 7-day Forecast rows idempotently.

Run (from backend/): python -m app.market.forecast_job
"""
from __future__ import annotations

import logging
import sys
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import clock
from app.db import SessionLocal
from app.market.accuracy import realized_accuracy
from app.models import Crop, Forecast, MarketPrice

log = logging.getLogger("market.forecast_job")

MAX_STALE_DAYS = 3
MAX_GAP_DAYS = 3
FULL_EVAL_DAYS = 90
MIN_LGBM_HISTORY = 45


def _ensure_ml_path() -> None:
    repo_root = Path(__file__).resolve().parents[3]
    if (repo_root / "ml").is_dir() and str(repo_root) not in sys.path:
        sys.path.insert(0, str(repo_root))


def _pure_seasonal_naive_band(prices: np.ndarray, h: int) -> tuple[int, int, int]:
    """Zero-dependency fallback matching ml.forecast.model.seasonal_naive_band."""
    import numpy as np  # lazy: numpy/pandas are heavy; the web app imports this module without running forecasts

    n = len(prices)
    point = float(prices[n - 1 + h - 7]) if n >= 7 else float(prices[-1])
    if n >= 14:
        diffs = np.abs(prices[7:] - prices[:-7])
        diffs = diffs[~np.isnan(diffs)]
        half = float(np.percentile(diffs, 80)) if len(diffs) > 0 else 0.05 * point
    else:
        half = 0.08 * point
    half = max(half, 0.05 * point, 100.0)
    mid_p = max(100, int(round(point)))
    lo_p = max(100, int(round(point - half)))
    hi_p = max(mid_p, int(round(point + half)))
    return lo_p, mid_p, hi_p


def compute_advice(today_poisha: int, forecasts: list, freshness_hours: int) -> dict:
    """Recommend 'hold' or 'sell' within the crop's perishability window (freshness_hours)."""
    max_h = max(1, min(7, freshness_hours // 24))
    candidates = []
    for f in forecasts:
        h = f["horizon"] if isinstance(f, dict) else f.horizon
        if 1 <= h <= max_h:
            p = f["price_poisha"] if isinstance(f, dict) else f.price_poisha
            lo = f["low_poisha"] if isinstance(f, dict) else f.low_poisha
            candidates.append((h, p, lo))

    if not candidates or today_poisha <= 0:
        return {"advice": "sell", "best_horizon": 0, "expected_gain_poisha": 0, "reason": "no_horizon"}

    best_h, best_p, best_lo = max(candidates, key=lambda x: x[1])
    gain = best_p - today_poisha
    min_gain = max(100, int(round(0.03 * today_poisha)))  # at least 1 taka/kg and +3%

    if gain >= min_gain and best_lo >= int(round(0.95 * today_poisha)):
        return {
            "advice": "hold",
            "best_horizon": best_h,
            "expected_gain_poisha": gain,
            "reason": f"expected_gain_{gain}_poisha_in_{best_h}d",
        }
    return {
        "advice": "sell",
        "best_horizon": 0,
        "expected_gain_poisha": max(0, gain),
        "reason": "sell_now_within_freshness_window",
    }


def _upsert_forecast_row(
    db: Session,
    market_id: str,
    crop_id: str,
    run_date: date,
    horizon: int,
    low_poisha: int,
    price_poisha: int,
    high_poisha: int,
    model: str,
    model_version: str,
) -> None:
    lo_p, mid_p, hi_p = sorted((low_poisha, price_poisha, high_poisha))
    target_date = run_date + timedelta(days=horizon)
    row = db.scalar(
        select(Forecast).where(
            Forecast.market_id == market_id,
            Forecast.crop_id == crop_id,
            Forecast.run_date == run_date,
            Forecast.horizon == horizon,
        )
    )
    if row is None:
        db.add(
            Forecast(
                market_id=market_id,
                crop_id=crop_id,
                run_date=run_date,
                target_date=target_date,
                horizon=horizon,
                price_poisha=mid_p,
                low_poisha=lo_p,
                high_poisha=hi_p,
                model=model,
                model_version=model_version,
            )
        )
    else:
        row.target_date = target_date
        row.price_poisha = mid_p
        row.low_poisha = lo_p
        row.high_poisha = hi_p
        row.model = model
        row.model_version = model_version


def forecast_series(
    db: Session,
    market_id: str,
    crop_id: str,
    run_date: date,
    max_stale_days: int = MAX_STALE_DAYS,
) -> dict:
    """Generate and persist 7-day forecasts for one (market_id, crop_id) pair.

    Falls back honestly to seasonal_naive whenever data is stale, sparse, gappy,
    or LightGBM fails to beat the seasonal-naive baseline in rolling-origin evaluation.
    """
    rows = db.scalars(
        select(MarketPrice)
        .where(
            MarketPrice.market_id == market_id,
            MarketPrice.crop_id == crop_id,
            MarketPrice.source == "dam",
            MarketPrice.date <= run_date,
        )
        .order_by(MarketPrice.date)
    ).all()

    if not rows:
        return {
            "market_id": market_id,
            "crop_id": crop_id,
            "model": None,
            "model_version": None,
            "stale": True,
            "stale_days": None,
            "fallback_reason": "no_price_history",
            "lgbm_mape": None,
            "baseline_mape": None,
            "rows_written": 0,
        }

    latest_date = rows[-1].date
    stale_days = (run_date - latest_date).days
    is_stale = stale_days > max_stale_days

    import numpy as np  # lazy: see _pure_seasonal_naive_band
    import pandas as pd

    df_raw = pd.DataFrame(
        {
            "market_id": market_id,
            "crop_id": crop_id,
            "date": pd.to_datetime([r.date for r in rows]),
            "price": [float(r.wholesale_poisha) for r in rows],
        }
    )

    _ensure_ml_path()
    try:
        from ml.forecast.evaluate import report_all
        from ml.forecast.features import fill_gaps
        from ml.forecast.model import LGBMPriceForecaster, seasonal_naive_band

        df_filled = fill_gaps(df_raw, max_gap=MAX_GAP_DAYS)
        series = df_filled["price"].to_numpy(dtype=float)
        ml_available = True
    except (ImportError, OSError) as exc:
        log.warning("ML forecast module unavailable (%s); using seasonal_naive fallback", exc)
        series = df_raw["price"].to_numpy(dtype=float)
        df_filled = df_raw
        ml_available = False

    chosen_model = "seasonal_naive"
    model_version = "seasonal-naive-stale-v1" if is_stale else "seasonal-naive-v1"
    fallback_reason = f"stale_data_{stale_days}d" if is_stale else None
    lgbm_mape = None
    baseline_mape = None
    points = None

    has_recent_nan = len(series) >= 35 and bool(np.isnan(series[-35:]).any())
    # Carry long gaps forward (past-only): dropping NaNs misaligns lag 7; interpolating leaks future prices.
    series = pd.Series(series).ffill().to_numpy(dtype=float)
    if not is_stale and ml_available and len(series) >= MIN_LGBM_HISTORY and not has_recent_nan:
        # Run rolling-origin evaluation on the gap-filled series to verify LightGBM beats seasonal-naive.
        eval_days = min(FULL_EVAL_DAYS, len(series) - 35 - 7)
        if eval_days >= 7:
            scores = report_all(series, days=eval_days, refit_every=14)
            lgbm_mape = round(scores["lgbm"]["mean"], 3)
            baseline_mape = round(scores["seasonal_naive"]["mean"], 3)
            beats = scores["beats_seasonal_naive"]
        else:
            beats = True  # Too short for rolling eval, allow LightGBM if fit succeeds

        if beats:
            try:
                forecaster = LGBMPriceForecaster().fit(df_filled)
                points = forecaster.predict_from_history(df_filled)
                chosen_model = "lgbm"
                model_version = forecaster.version
                fallback_reason = None
            except Exception as exc:
                log.warning("LightGBM fallback for (%s, %s): %s", market_id, crop_id, exc)
                fallback_reason = "lgbm_fit_failed"
                model_version = "seasonal-naive-fallback-v1"
        else:
            fallback_reason = "lgbm_did_not_beat_baseline"
            model_version = "seasonal-naive-fallback-v1"
    elif not is_stale and fallback_reason is None:
        if has_recent_nan:
            fallback_reason = "long_price_gap"
        elif len(series) < MIN_LGBM_HISTORY:
            fallback_reason = f"short_history_{len(series)}d"
        elif not ml_available:
            fallback_reason = "ml_package_unavailable"

    # Build 7 horizons using either LightGBM or honest seasonal-naive fallback.
    if points is None:
        for h in range(1, 8):
            if ml_available:
                pt = seasonal_naive_band(series, h)
                lo_p, mid_p, hi_p = pt.low_poisha, pt.price_poisha, pt.high_poisha
            else:
                lo_p, mid_p, hi_p = _pure_seasonal_naive_band(series, h)
            _upsert_forecast_row(db, market_id, crop_id, run_date, h, lo_p, mid_p, hi_p, chosen_model, model_version)
    else:
        for pt in points:
            _upsert_forecast_row(
                db, market_id, crop_id, run_date, pt.horizon,
                pt.low_poisha, pt.price_poisha, pt.high_poisha, chosen_model, model_version
            )

    db.commit()
    return {
        "market_id": market_id,
        "crop_id": crop_id,
        "model": chosen_model,
        "model_version": model_version,
        "stale": is_stale,
        "stale_days": stale_days,
        "fallback_reason": fallback_reason,
        "lgbm_mape": lgbm_mape,
        "baseline_mape": baseline_mape,
        "rows_written": 7,
    }


def run_all_forecasts(db: Session, run_date: date | None = None) -> list[dict]:
    """Run forecasts for every (market_id, crop_id) present in MarketPrice."""
    run_date = run_date or clock.today()
    pairs = db.execute(
        select(MarketPrice.market_id, MarketPrice.crop_id)
        .where(MarketPrice.source == "dam")
        .distinct()
    ).all()
    results = [forecast_series(db, m, c, run_date=run_date) for m, c in pairs]
    return results


def forecast_metrics_summary(db: Session, run_date: date | None = None) -> dict:
    """Summarize forecast coverage, model mix, and latest DAM price freshness for admin summary."""
    latest_run = run_date or db.scalar(select(func.max(Forecast.run_date)))
    latest_dam = db.scalar(select(func.max(MarketPrice.date)).where(MarketPrice.source == "dam"))
    if latest_run is None:
        return {
            "latestRunDate": None,
            "latestDamDate": latest_dam.isoformat() if latest_dam else None,
            "seriesCount": 0,
            "lgbmSeries": 0,
            "fallbackSeries": 0,
            "staleData": latest_dam is None,
            "accuracy": realized_accuracy(db),
        }

    rows = db.scalars(select(Forecast).where(Forecast.run_date == latest_run, Forecast.horizon == 1)).all()
    lgbm_count = sum(1 for r in rows if r.model == "lgbm")
    fallback_count = len(rows) - lgbm_count
    stale_days = (latest_run - latest_dam).days if latest_dam else None
    return {
        "latestRunDate": latest_run.isoformat(),
        "latestDamDate": latest_dam.isoformat() if latest_dam else None,
        "staleDays": stale_days,
        "staleData": stale_days is None or stale_days > MAX_STALE_DAYS,
        "seriesCount": len(rows),
        "lgbmSeries": lgbm_count,
        "fallbackSeries": fallback_count,
        "accuracy": realized_accuracy(db),
    }


if __name__ == "__main__":
    with SessionLocal() as s:
        summary = run_all_forecasts(s)
    for item in summary:
        print(item)
