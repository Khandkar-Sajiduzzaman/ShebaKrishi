"""LightGBM multi-horizon price forecast model with quantile prediction bands.

Predicts price delta (target - origin_price) so tree splits generalize across price levels,
and trains three models (q10, median, q90) so every Forecast row has a calibrated [low, high] band.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

from .baseline import seasonal_naive
from .features import HORIZONS, KEYS, origin_features, training_frame

FEATURE_COLS = [
    "price",
    "lag_1",
    "lag_2",
    "lag_3",
    "lag_7",
    "lag_14",
    "lag_28",
    "roll_7",
    "roll_28",
    "dow",
    "doy_sin",
    "doy_cos",
    "h",
]

# Need at least 28 days for lag_28/roll_28 plus enough origin-horizon pairs to fit trees.
MIN_HISTORY_DAYS = 45
MODEL_VERSION = "lgbm-delta-v1"


@dataclass
class ForecastPoint:
    horizon: int
    price_poisha: int
    low_poisha: int
    high_poisha: int


def _lgbm_params(objective: str, alpha: float | None = None) -> dict:
    params = {
        "objective": objective,
        "n_estimators": 80,
        "learning_rate": 0.05,
        "num_leaves": 15,
        "max_depth": 4,
        "min_child_samples": 5,
        "subsample": 0.85,
        "subsample_freq": 1,
        "colsample_bytree": 0.85,
        "random_state": 42,
        "n_jobs": 1,
        "verbose": -1,
    }
    if alpha is not None:
        params["alpha"] = alpha
    return params


class LGBMPriceForecaster:
    """Fits median (L1) + q10/q90 quantile LightGBM regressors on price deltas."""

    def __init__(self, version: str = MODEL_VERSION):
        self.version = version
        self.med_model: lgb.LGBMRegressor | None = None
        self.low_model: lgb.LGBMRegressor | None = None
        self.high_model: lgb.LGBMRegressor | None = None

    @property
    def is_fitted(self) -> bool:
        return self.med_model is not None and self.low_model is not None and self.high_model is not None

    def fit(self, df: pd.DataFrame) -> "LGBMPriceForecaster":
        """Train on a filled daily DataFrame with columns (market_id, crop_id, date, price)."""
        tf = training_frame(df)
        if tf.empty or len(tf) < 35:
            raise ValueError(f"not enough training rows after lag_28/roll_28: got {len(tf)}")

        X = tf[FEATURE_COLS]
        # Predict change from origin price so trees extrapolate cleanly to new price regimes.
        y = tf["target"] - tf["price"]

        self.med_model = lgb.LGBMRegressor(**_lgbm_params("regression_l1"))
        self.low_model = lgb.LGBMRegressor(**_lgbm_params("quantile", alpha=0.10))
        self.high_model = lgb.LGBMRegressor(**_lgbm_params("quantile", alpha=0.90))

        self.med_model.fit(X, y)
        self.low_model.fit(X, y)
        self.high_model.fit(X, y)
        return self

    def predict_from_history(self, df: pd.DataFrame, horizons=HORIZONS) -> list[ForecastPoint]:
        """Predict horizons from a filled history DataFrame whose last row is the origin day t."""
        if not self.is_fitted:
            raise RuntimeError("LGBMPriceForecaster is not fitted")

        feats = origin_features(df)
        last = feats.iloc[[-1]].copy()
        if last[["lag_28", "roll_28"]].isna().any().any():
            raise ValueError("insufficient recent history at origin for lag_28/roll_28")

        base_price = float(last["price"].iloc[0])
        rows = pd.concat([last.assign(h=h) for h in horizons], ignore_index=True)
        X = rows[FEATURE_COLS]

        med_preds = base_price + self.med_model.predict(X)
        low_preds = base_price + self.low_model.predict(X)
        high_preds = base_price + self.high_model.predict(X)

        out: list[ForecastPoint] = []
        for h, lo, mid, hi in zip(horizons, low_preds, med_preds, high_preds):
            # Clamp to >= 100 poisha (1 taka/kg) and sort to prevent quantile crossing.
            lo_p, mid_p, hi_p = sorted((max(100, int(round(lo))), max(100, int(round(mid))), max(100, int(round(hi)))))
            out.append(ForecastPoint(horizon=int(h), price_poisha=mid_p, low_poisha=lo_p, high_poisha=hi_p))
        return out

    def save(self, path: str | Path) -> None:
        """Serialize boosters to JSON text (no pickle) for safe loading across restarts."""
        if not self.is_fitted:
            raise RuntimeError("cannot save unfitted forecaster")
        payload = {
            "version": self.version,
            "feature_cols": FEATURE_COLS,
            "med": self.med_model.booster_.model_to_string(),
            "low": self.low_model.booster_.model_to_string(),
            "high": self.high_model.booster_.model_to_string(),
        }
        Path(path).write_text(json.dumps(payload), encoding="utf-8")

    @classmethod
    def load(cls, path: str | Path) -> "LGBMPriceForecaster":
        payload = json.loads(Path(path).read_text(encoding="utf-8"))
        inst = cls(version=payload["version"])
        inst.med_model = lgb.Booster(model_str=payload["med"])
        inst.low_model = lgb.Booster(model_str=payload["low"])
        inst.high_model = lgb.Booster(model_str=payload["high"])
        return inst


class _BoosterAdapter:
    """Wraps a loaded LightGBM Booster to match LGBMRegressor.predict(X) when loaded from JSON."""

    def __init__(self, booster: lgb.Booster):
        self._booster = booster

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        return self._booster.predict(X)


def load_forecaster(path: str | Path) -> LGBMPriceForecaster:
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    inst = LGBMPriceForecaster(version=payload["version"])
    inst.med_model = _BoosterAdapter(lgb.Booster(model_str=payload["med"]))
    inst.low_model = _BoosterAdapter(lgb.Booster(model_str=payload["low"]))
    inst.high_model = _BoosterAdapter(lgb.Booster(model_str=payload["high"]))
    return inst


def _series_to_frame(prices: np.ndarray, start_date: date = date(2026, 1, 1),
                     market_id: str = "dhaka", crop_id: str = "tomato") -> pd.DataFrame:
    dates = pd.date_range(start_date, periods=len(prices), freq="D")
    return pd.DataFrame({
        "market_id": market_id,
        "crop_id": crop_id,
        "date": dates,
        "price": np.asarray(prices, dtype=float),
    })


def make_rolling_lgbm_forecaster(start_date: date = date(2026, 1, 1), refit_every: int = 14):
    """Return a leak-free forecaster(prices, origin, h) compatible with evaluate.rolling_origin.

    Only reads prices[:origin + 1]. Falls back to seasonal_naive if history before origin is too short.
    """
    state: dict = {"last_fit": None, "model": None, "preds": {}}

    def forecaster(prices: np.ndarray, origin: int, h: int) -> float:
        hist = np.asarray(prices[: origin + 1], dtype=float)
        if len(hist) < MIN_HISTORY_DAYS or np.isnan(hist[-35:]).any():
            return seasonal_naive(hist, len(hist) - 1, h)

        need_refit = (
            state["model"] is None
            or state["last_fit"] is None
            or origin < state["last_fit"]
            or (origin - state["last_fit"]) >= refit_every
        )
        df_hist = _series_to_frame(hist, start_date=start_date)
        if need_refit:
            try:
                model = LGBMPriceForecaster().fit(df_hist)
                state["model"] = model
                state["last_fit"] = origin
                state["preds"].clear()
            except ValueError:
                return seasonal_naive(hist, len(hist) - 1, h)

        if origin not in state["preds"]:
            try:
                pts = state["model"].predict_from_history(df_hist)
                state["preds"][origin] = {pt.horizon: float(pt.price_poisha) for pt in pts}
            except ValueError:
                return seasonal_naive(hist, len(hist) - 1, h)

        return state["preds"][origin][h]

    return forecaster


def seasonal_naive_band(prices: np.ndarray, h: int) -> ForecastPoint:
    """Fallback forecast using y(t + h - 7) and historical 7-day residual spread for [low, high]."""
    assert 1 <= h <= 7
    n = len(prices)
    if n >= 7:
        point = float(prices[n - 1 + h - 7])
    else:
        point = float(prices[-1])

    # Estimate band half-width from empirical 7-day absolute diffs (floor at 5% of point).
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
    return ForecastPoint(horizon=h, price_poisha=mid_p, low_poisha=lo_p, high_poisha=hi_p)
