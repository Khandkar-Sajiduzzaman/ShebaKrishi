import numpy as np
import pandas as pd

from ml.forecast.baseline import last_value, seasonal_naive
from ml.forecast.evaluate import mape, report, rolling_origin
from ml.forecast.features import fill_gaps, training_frame


def weekly_series(n=200):
    """Price with a clean 7-day pattern: seasonal naive should be (almost) perfect on it."""
    return np.array([4000 + 100 * (i % 7) for i in range(n)], dtype=float)


def test_mape_known_value():
    assert round(mape([100, 200], [110, 180]), 6) == 10.0


def test_seasonal_naive_is_perfect_on_a_weekly_pattern_and_last_value_is_not():
    r = report(weekly_series())
    assert r["seasonal_naive"]["mean"] < 1e-9
    assert r["last_value"]["mean"] > 1


def test_baselines_ignore_everything_after_the_origin():
    p = weekly_series()
    q = p.copy()
    q[101:] = 1.0  # wreck the future
    assert seasonal_naive(p, 100, 5) == seasonal_naive(q, 100, 5)
    assert last_value(p, 100, 5) == last_value(q, 100, 5)


def test_seasonal_naive_short_history_never_wraps_to_the_future():
    p = np.arange(20, dtype=float) * 100 + 4000  # rising, so a wrap to the array tail is obvious
    q = p.copy()
    q[3:] = 1.0  # wreck everything after origin 2
    for h in range(1, 8):
        assert seasonal_naive(p, 2, h) == seasonal_naive(q, 2, h)
    assert seasonal_naive(p, 2, 1) == p[2]  # no same weekday last week yet -> today's price, not prices[-4]


def test_fill_gaps_carries_short_gaps_but_not_long_ones():
    d = pd.date_range("2026-01-01", periods=10)
    df = pd.DataFrame({"market_id": "dhaka", "crop_id": "tomato", "date": d, "price": np.arange(1.0, 11)})
    df = df.drop([2, 3, 6, 7, 8])  # gaps: 2 days, then 3 days
    out = fill_gaps(df, max_gap=2)
    assert out["price"].isna().sum() == 1  # the third missing day of the 3-day gap


def test_training_frame_target_is_h_days_ahead_and_has_no_nan():
    d = pd.date_range("2026-01-01", periods=80)
    df = pd.DataFrame({"market_id": "dhaka", "crop_id": "tomato", "date": d, "price": np.arange(80, dtype=float)})
    tf = training_frame(df)
    assert not tf[["target", "lag_28", "roll_28"]].isna().any().any()
    row = tf[(tf["h"] == 3)].iloc[0]
    assert row["target"] == row["price"] + 3          # price rises 1 per day
    assert row["lag_7"] == row["price"] - 7


def test_eval_cli_reads_a_csv_and_scores_the_baselines(tmp_path):
    from ml.forecast.eval_cli import run
    d = pd.date_range("2026-01-01", periods=150)
    pd.DataFrame({"date": d, "market_id": "dhaka", "crop_id": "tomato",
                  "price": [4000 + 100 * (i % 7) for i in range(150)]}).to_csv(tmp_path / "p.csv", index=False)
    assert run(str(tmp_path / "p.csv"), "tomato")["seasonal_naive"]["mean"] < 1e-9
