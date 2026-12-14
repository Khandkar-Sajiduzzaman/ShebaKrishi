"""Rolling-origin evaluation. For each origin day in the last `days` days, forecast h=1..7 using only
data up to that day, then compare with what happened. Metric: MAPE (mean absolute % error)."""
import numpy as np

from .baseline import last_value, seasonal_naive


def mape(actual, predicted) -> float:
    actual, predicted = np.asarray(actual, float), np.asarray(predicted, float)
    return float(np.mean(np.abs(actual - predicted) / actual) * 100)


def rolling_origin(prices: np.ndarray, forecaster, days: int = 90) -> dict:
    """Returns {h: MAPE%} for h=1..7 plus 'mean'. forecaster(prices, origin, h) must only read prices[:origin+1]."""
    n = len(prices)
    origins = range(n - days - 7, n - 7)  # leave 7 days after the last origin so every h has an answer
    out = {}
    for h in range(1, 8):
        actual = [prices[o + h] for o in origins]
        pred = [forecaster(prices, o, h) for o in origins]
        out[h] = mape(actual, pred)
    out["mean"] = float(np.mean([out[h] for h in range(1, 8)]))
    return out


def report(prices: np.ndarray, days: int = 90) -> dict:
    return {"seasonal_naive": rolling_origin(prices, seasonal_naive, days),
            "last_value": rolling_origin(prices, last_value, days)}
