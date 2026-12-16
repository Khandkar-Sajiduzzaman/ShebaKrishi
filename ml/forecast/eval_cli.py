"""Print forecast MAPE (baselines + optional LightGBM) for one crop from a price CSV.

Run (from the repo root):
    python -m ml.forecast.eval_cli prices.csv tomato [market] [--lgbm] [--report eval_report.md]
CSV columns: date,market_id,crop_id,price     (price = integer poisha per kg; make it with app.market.export)
"""
import argparse
import sys
from pathlib import Path

import pandas as pd

from .evaluate import format_eval_report, report, report_all
from .features import fill_gaps

NEED_DAYS = 97  # 90 origins + 7 days ahead, see evaluate.rolling_origin


def run(csv_path: str, crop: str, market: str | None = None, include_lgbm: bool = False, days: int = 90) -> dict:
    df = pd.read_csv(csv_path, parse_dates=["date"])
    df = df[df["crop_id"] == crop]
    if market:
        df = df[df["market_id"] == market]
    if df.empty:
        raise SystemExit(f"no rows for crop {crop!r}")
    if df["market_id"].nunique() > 1:
        raise SystemExit("several markets in the file: pass the market id as the third argument")
    series = fill_gaps(df)["price"].to_numpy()
    need = days + 7
    if len(series) < need or pd.isna(series).any():
        raise SystemExit(f"need {need}+ days without long gaps, got {len(series)} days and {int(pd.isna(series).sum())} empty")
    if include_lgbm:
        return report_all(series, days=days)
    return report(series, days=days)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Evaluate price forecast models on exported DAM CSV.")
    p.add_argument("csv_path")
    p.add_argument("crop")
    p.add_argument("market", nargs="?", default=None)
    p.add_argument("--lgbm", action="store_true", help="Include LightGBM rolling-origin evaluation")
    p.add_argument("--days", type=int, default=90, help="Number of rolling origins (default: 90)")
    p.add_argument("--report", type=str, default=None, help="Optional path to write Markdown eval report")
    args = p.parse_args()

    scores = run(args.csv_path, args.crop, args.market, include_lgbm=args.lgbm, days=args.days)
    for name in ("lgbm", "seasonal_naive", "last_value"):
        if name not in scores:
            continue
        s = scores[name]
        print(f"{name:15}", "  ".join(f"h{h}={s[h]:.1f}%" for h in range(1, 8)), f" mean={s['mean']:.1f}%")
    if "beats_seasonal_naive" in scores:
        print(f"beats_seasonal_naive={scores['beats_seasonal_naive']}  under_10pct={scores['lgbm_under_10pct']}")
    if args.report:
        label = f"{args.market or 'default'}/{args.crop}"
        Path(args.report).write_text(format_eval_report({label: scores}), encoding="utf-8")
