"""Turn a daily price table into model features. Prices are integer poisha per kg."""
import numpy as np
import pandas as pd

LAGS = (1, 2, 3, 7, 14, 28)
HORIZONS = range(1, 8)
KEYS = ["market_id", "crop_id"]


def fill_gaps(df: pd.DataFrame, max_gap: int = 3) -> pd.DataFrame:
    """One row per calendar day per (market, crop). Gaps up to max_gap days are carried forward;
    longer gaps stay empty (NaN) so we never invent a price for a week we know nothing about."""
    out = []
    for (m, c), g in df.groupby(KEYS):
        g = g.set_index("date")["price"].sort_index()
        g = g.reindex(pd.date_range(g.index.min(), g.index.max(), freq="D"))
        g = g.ffill(limit=max_gap)
        out.append(pd.DataFrame({"market_id": m, "crop_id": c, "date": g.index, "price": g.values}))
    return pd.concat(out, ignore_index=True)


def origin_features(df: pd.DataFrame) -> pd.DataFrame:
    """Features known on each origin day t (nothing from after t). lag_k = price k days before t."""
    df = df.sort_values(KEYS + ["date"]).reset_index(drop=True)
    g = df.groupby(KEYS)["price"]
    for k in LAGS:
        df[f"lag_{k}"] = g.shift(k)
    for w in (7, 28):
        df[f"roll_{w}"] = g.transform(lambda s, w=w: s.rolling(w).mean())  # includes day t, nothing later
    df["dow"] = df["date"].dt.day_of_week
    doy = df["date"].dt.day_of_year
    df["doy_sin"] = np.sin(2 * np.pi * doy / 365.25)
    df["doy_cos"] = np.cos(2 * np.pi * doy / 365.25)
    return df


def training_frame(df: pd.DataFrame) -> pd.DataFrame:
    """Stack one block per horizon h: features at origin t, target = price at t+h. One model, h is a feature."""
    feats = origin_features(df)
    blocks = []
    for h in HORIZONS:
        b = feats.copy()
        b["h"] = h
        b["target"] = b.groupby(KEYS)["price"].shift(-h)
        blocks.append(b)
    out = pd.concat(blocks, ignore_index=True)
    return out.dropna(subset=["target", "lag_28", "roll_28"]).reset_index(drop=True)
