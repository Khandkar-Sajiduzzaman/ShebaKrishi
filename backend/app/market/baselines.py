"""The forecast used unless LightGBM proves better on the series itself. numpy only, so the live server can run it.

Why "same as today" is the default: on DAM's real daily retail prices (tomato, mango, apple, green papaya; all
divisions; 1,790 forecast days in 2026) it was off by 5.7 percent on average, "same weekday last week" by 8.7.
Most days the published price does not move at all. See ml/forecast/eval_report.md.
"""
import numpy as np

HORIZONS = range(1, 8)
MIN_BACKTEST = 28  # origins needed before a series may choose the weekly pattern over today's price
BACKTEST_DAYS = 90
BAND_DAYS = 365
PRIOR_WEIGHT = 60  # a young series leans on PRIOR_LOW/HIGH, an old one on its own past errors
# 10th and 90th percentile of the change in log price after 1..7 days: DAM retail, 25 vegetables and fruits, 2020-2025
PRIOR_LOW = (-0.057, -0.095, -0.118, -0.129, -0.154, -0.167, -0.182)
PRIOR_HIGH = (0.054, 0.095, 0.123, 0.134, 0.154, 0.167, 0.182)


def _past_errors(p: np.ndarray, h: int, name: str, days: int) -> np.ndarray:
    """log(actual / forecast) for the last `days` origins whose answer, h days later, is already known."""
    last = len(p) - 1 - h
    origins = np.arange(max(6, last - days + 1), last + 1)
    guess = p[origins] if name == "last_value" else p[origins + h - 7]
    return np.log(p[origins + h] / guess)


def backtest(prices) -> dict[str, float]:
    """Mean absolute percent error over horizons 1..7 of both simple methods on this series. {} if it is too short."""
    p = np.asarray(prices, dtype=float)
    if len(p) < MIN_BACKTEST + 13:
        return {}
    return {name: float(np.mean([np.mean(np.abs(np.expm1(-_past_errors(p, h, name, BACKTEST_DAYS)))) for h in HORIZONS])) * 100
            for name in ("last_value", "seasonal_naive")}


def forecast(prices) -> tuple[str, list[tuple[int, int, int]]]:
    """(method, [(low, price, high) in poisha for 1..7 days ahead]). low..high is meant to hold 8 real prices in 10."""
    p = np.asarray(prices, dtype=float)
    scores = backtest(p)
    name = "seasonal_naive" if scores and scores["seasonal_naive"] < scores["last_value"] else "last_value"
    out = []
    for h in HORIZONS:
        mid = p[-1] if name == "last_value" else p[len(p) - 1 + h - 7]
        errors = _past_errors(p, h, name, BAND_DAYS) if len(p) > 6 + h else np.array([])
        w = len(errors) / (len(errors) + PRIOR_WEIGHT)
        own_low, own_high = np.quantile(errors, (0.1, 0.9)) if len(errors) else (0.0, 0.0)
        low = min(0.0, w * own_low + (1 - w) * PRIOR_LOW[h - 1])
        high = max(0.0, w * own_high + (1 - w) * PRIOR_HIGH[h - 1])
        out.append(tuple(max(100, int(round(mid * np.exp(x)))) for x in (low, 0.0, high)))  # never below 1 taka
    return name, out
