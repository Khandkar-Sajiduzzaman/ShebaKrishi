"""The default forecast: today's price, unless the series itself shows a weekly pattern."""
import numpy as np

from app.market import baselines


def test_a_price_that_moves_in_steps_is_forecast_as_today_with_a_range_around_it():
    prices = np.repeat([4000, 4400, 4200, 5000, 4800, 4600, 5200, 5400, 5000, 4700], 11)
    name, out = baselines.forecast(prices)
    assert name == "last_value" and [mid for _, mid, _ in out] == [4700] * 7
    assert all(low < mid < high for low, mid, high in out)
    widths = [high - low for low, _, high in out]
    assert widths == sorted(widths)  # further ahead is less certain


def test_a_weekly_pattern_is_used_only_when_the_series_proves_it():
    week = [4000, 4300, 4600, 4400, 3900, 3700, 3800]
    assert baselines.forecast(np.tile(week, 12))[0] == "seasonal_naive"
    assert [mid for _, mid, _ in baselines.forecast(np.tile(week, 12))[1]] == week
    assert baselines.forecast(np.tile(week, 2))[0] == "last_value"  # two weeks prove nothing


def test_one_price_or_a_flat_price_still_gives_a_usable_range():
    for prices in ([4000], [4000] * 100):
        name, out = baselines.forecast(prices)
        assert name == "last_value" and all(100 <= low < 4000 < high for low, _, high in out)


def test_backtest_only_scores_answers_already_known():
    prices = 4000 + np.arange(60) * 10.0
    assert baselines.backtest(prices[:40]) == {}
    scores = baselines.backtest(prices)
    assert 0 < scores["last_value"] < scores["seasonal_naive"]
