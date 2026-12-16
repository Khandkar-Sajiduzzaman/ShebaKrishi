import numpy as np
import pandas as pd

from ml.forecast.eval_cli import run as eval_run
from ml.forecast.evaluate import format_eval_report, report_all
from ml.forecast.model import LGBMPriceForecaster, load_forecaster, make_rolling_lgbm_forecaster


def _seasonal_trend_series(n: int = 170) -> np.ndarray:
    """Weekly pattern + smooth linear trend + slight deterministic wobble."""
    i = np.arange(n, dtype=float)
    weekly = np.array([0, 120, 260, 180, -80, -220, -140])[i.astype(int) % 7]
    return 4000.0 + 12.0 * i + weekly


def test_lgbm_forecaster_fits_predicts_ordered_bands_and_roundtrips(tmp_path):
    prices = _seasonal_trend_series(120)
    df = pd.DataFrame({
        "market_id": "manikganj",
        "crop_id": "tomato",
        "date": pd.date_range("2026-01-01", periods=len(prices), freq="D"),
        "price": prices,
    })
    m = LGBMPriceForecaster().fit(df)
    pts = m.predict_from_history(df)
    assert [p.horizon for p in pts] == list(range(1, 8))
    for p in pts:
        assert p.low_poisha <= p.price_poisha <= p.high_poisha

    model_file = tmp_path / "lgbm.json"
    m.save(model_file)
    loaded = load_forecaster(model_file)
    pts2 = loaded.predict_from_history(df)
    assert pts2 == pts


def test_rolling_lgbm_forecaster_ignores_future_after_origin():
    p = _seasonal_trend_series(140)
    q = p.copy()
    q[101:] = 100.0  # corrupt everything after origin 100
    f1 = make_rolling_lgbm_forecaster(refit_every=7)
    f2 = make_rolling_lgbm_forecaster(refit_every=7)
    for h in range(1, 8):
        assert f1(p, 100, h) == f2(q, 100, h)


def test_lgbm_beats_seasonal_naive_on_trending_weekly_series_and_formats_report(tmp_path):
    prices = _seasonal_trend_series(180)
    res = report_all(prices, days=90, refit_every=15)
    assert res["beats_seasonal_naive"] is True
    assert res["lgbm_under_10pct"] is True
    assert res["lgbm"]["mean"] < res["seasonal_naive"]["mean"]

    md = format_eval_report({"manikganj/tomato": res})
    assert "lgbm" in md and "seasonal_naive" in md and "Yes" in md

    csv_path = tmp_path / "prices.csv"
    pd.DataFrame({
        "date": pd.date_range("2026-01-01", periods=len(prices)),
        "market_id": "manikganj",
        "crop_id": "tomato",
        "price": prices.astype(int),
    }).to_csv(csv_path, index=False)
    cli_res = eval_run(str(csv_path), "tomato", "manikganj", include_lgbm=True)
    assert cli_res["beats_seasonal_naive"] is True
