"""DAM daily price ingest. CSV in, MarketPrice rows out. Safe to run twice on the same file.

CSV columns (one row per commodity, market, day and price type; prices in taka per kg):
    date,market,commodity,price_type,min,max
    2026-12-10,dhaka,Tomato,wholesale,38,42

Run:  python -m app.market.dam path/to/prices.csv
"""
import csv
import sys
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import MarketPrice

# DAM commodity name -> our crop id. Verified against https://market.dam.gov.bd/commodity_wise_report
# (<select id="Commodity_id"> option value 981|Tomato). A name not listed here is skipped with a reason.
# shortcut: DAM has no ripe papaya or apple row, so only tomato is a real feed; mango is mapped in case a row appears.
CROP_MAP = {"Tomato": "tomato", "Mango": "mango"}

# DAM spells the district "Manikgonj"; seed.py gives both hubs district_market_id "manikganj".
# Without this, an import never produces a row the hubs can read.
MARKET_ALIASES = {"manikgonj": "manikganj"}


def to_poisha(taka_per_kg) -> int:
    """Taka per kg -> whole poisha, round half up. Decimal, never float: this is money."""
    return int((Decimal(str(taka_per_kg)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def parse_rows(rows):
    """Return (prices, skipped). prices: one dict per (market, crop, day). skipped: [(row, reason)]."""
    merged, skipped = {}, []
    for r in rows:
        crop = CROP_MAP.get((r.get("commodity") or "").strip())
        kind = (r.get("price_type") or "").strip().lower()
        if not crop:
            skipped.append((r, "unknown_commodity"))
            continue
        if kind not in ("wholesale", "retail"):
            skipped.append((r, "unknown_price_type"))
            continue
        try:
            day, lo, hi = date.fromisoformat(r["date"]), Decimal(r["min"]), Decimal(r["max"])
        except Exception:
            skipped.append((r, "bad_value"))
            continue
        if lo <= 0 or hi < lo:
            skipped.append((r, "bad_range"))
            continue
        market = r["market"].strip().lower()
        key = (MARKET_ALIASES.get(market, market), crop, day)
        merged.setdefault(key, {})[kind] = to_poisha((lo + hi) / 2)  # midpoint of DAM's min-max range
    prices = []
    for (market, crop, day), p in merged.items():
        if "wholesale" not in p:
            skipped.append(({"market": market, "crop": crop, "date": str(day)}, "no_wholesale"))
            continue
        prices.append({"market_id": market, "crop_id": crop, "date": day,
                       "wholesale_poisha": p["wholesale"], "retail_poisha": p.get("retail")})
    return prices, skipped


def upsert_prices(db: Session, prices) -> tuple[int, int]:
    """Insert new rows, update changed ones. Returns (inserted, updated)."""
    inserted = updated = 0
    for p in prices:
        row = db.scalar(select(MarketPrice).where(
            MarketPrice.market_id == p["market_id"], MarketPrice.crop_id == p["crop_id"],
            MarketPrice.date == p["date"], MarketPrice.source == "dam"))
        if row is None:
            db.add(MarketPrice(**p, source="dam"))
            inserted += 1
        elif (row.wholesale_poisha, row.retail_poisha) != (p["wholesale_poisha"], p["retail_poisha"]):
            row.wholesale_poisha, row.retail_poisha = p["wholesale_poisha"], p["retail_poisha"]
            updated += 1
    db.commit()
    return inserted, updated


def main(path: str) -> None:
    with open(path, newline="", encoding="utf-8") as f:
        prices, skipped = parse_rows(csv.DictReader(f))
    with SessionLocal() as db:
        inserted, updated = upsert_prices(db, prices)
    print(f"inserted={inserted} updated={updated} skipped={len(skipped)}")
    for row, reason in skipped[:10]:
        print("  skipped:", reason, row)


if __name__ == "__main__":
    main(sys.argv[1])
