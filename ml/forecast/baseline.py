"""Two baselines. Any model we ship must beat the first one on the eval, or we ship the first one."""
import numpy as np


def seasonal_naive(prices: np.ndarray, origin: int, h: int) -> float:
    """y(t+h) = y(t+h-7): same weekday last week. Needs h <= 7 so the index is at or before the origin."""
    assert 1 <= h <= 7
    idx = origin + h - 7
    # A negative idx would wrap to the array tail and read prices from after the origin; no last week yet, use today.
    return float(prices[idx] if idx >= 0 else prices[origin])


def last_value(prices: np.ndarray, origin: int, h: int) -> float:
    """y(t+h) = y(t): tomorrow looks like today."""
    return float(prices[origin])
