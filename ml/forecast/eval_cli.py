"""Print baseline MAPE for one crop from a price CSV.

Run (from the repo root):  python -m ml.forecast.eval_cli prices.csv tomato
CSV columns: date,market_id,crop_id,price     (price = integer poisha per kg; make it with app.market.export)
"""
import sys

import pandas as pd

from .evaluate import report
from .features import fill_gaps

NEED_DAYS = 97  # 90 origins + 7 days ahead, see evaluate.rolling_origin


def run(csv_path: str, crop: str, market: str | None = None) -> dict:
    df = pd.read_csv(csv_path, parse_dates=["date"])
    df = df[df["crop_id"] == crop]
    if market:
        df = df[df["market_id"] == market]
    if df.empty:
        raise SystemExit(f"no rows for crop {crop!r}")
    if df["market_id"].nunique() > 1:
        raise SystemExit("several markets in the file: pass the market id as the third argument")
    series = fill_gaps(df)["price"].to_numpy()
    if len(series) < NEED_DAYS or pd.isna(series).any():
        raise SystemExit(f"need {NEED_DAYS}+ days without long gaps, got {len(series)} days and {int(pd.isna(series).sum())} empty")
    return report(series)


if __name__ == "__main__":
    for name, scores in run(*sys.argv[1:4]).items():
        print(f"{name:15}", "  ".join(f"h{h}={scores[h]:.1f}%" for h in range(1, 8)), f" mean={scores['mean']:.1f}%")
