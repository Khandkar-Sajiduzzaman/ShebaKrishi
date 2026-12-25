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


def report_all(prices: np.ndarray, days: int = 90, refit_every: int = 14) -> dict:
    """Evaluate LightGBM alongside seasonal-naive and last-value baselines over the same origins."""
    from .model import make_rolling_lgbm_forecaster

    res = report(prices, days=days)
    lgbm_forecaster = make_rolling_lgbm_forecaster(refit_every=refit_every)
    res["lgbm"] = rolling_origin(prices, lgbm_forecaster, days=days)
    res["beats_last_value"] = res["lgbm"]["mean"] < res["last_value"]["mean"]
    res["beats_seasonal_naive"] = res["lgbm"]["mean"] < res["seasonal_naive"]["mean"]
    res["lgbm_under_10pct"] = res["lgbm"]["mean"] < 10.0
    return res


def format_eval_report(series_results: dict[str, dict]) -> str:
    """Render a side-by-side Markdown evaluation report for one or more (market, crop) series."""
    lines = [
        "# Price Forecast Rolling-Origin Evaluation Report",
        "",
        "| Series | Model | h1 | h2 | h3 | h4 | h5 | h6 | h7 | Mean MAPE | Beats Naive? |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
    ]
    for label, scores in series_results.items():
        beats = "Yes" if scores.get("beats_seasonal_naive") else "No"
        for model_name in ("lgbm", "seasonal_naive", "last_value"):
            if model_name not in scores:
                continue
            m = scores[model_name]
            hs = " | ".join(f"{m[h]:.2f}%" for h in range(1, 8))
            flag = beats if model_name == "lgbm" else "-"
            lines.append(f"| {label} | {model_name} | {hs} | {m['mean']:.2f}% | {flag} |")
    return "\n".join(lines) + "\n"
