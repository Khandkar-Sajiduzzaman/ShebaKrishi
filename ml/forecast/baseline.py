"""Two baselines. Any model we ship must beat the first one on the eval, or we ship the first one."""
import numpy as np


def seasonal_naive(prices: np.ndarray, origin: int, h: int) -> float:
    """y(t+h) = y(t+h-7): same weekday last week. Needs h <= 7 so the index is at or before the origin."""
    assert 1 <= h <= 7
    return float(prices[origin + h - 7])


def last_value(prices: np.ndarray, origin: int, h: int) -> float:
    """y(t+h) = y(t): tomorrow looks like today."""
    return float(prices[origin])
