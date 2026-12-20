"""Dump wholesale prices from the DB to a CSV the forecast code reads.

Run (from backend/):  python -m app.market.export prices.csv
"""
import csv
import sys

from sqlalchemy import select

from app.db import SessionLocal
from app.models import MarketPrice


def rows(db):
    q = (select(MarketPrice).where(MarketPrice.source == "dam")
         .order_by(MarketPrice.market_id, MarketPrice.crop_id, MarketPrice.date))
    return [(p.date.isoformat(), p.market_id, p.crop_id, p.wholesale_poisha) for p in db.scalars(q)]


def main(path: str) -> None:
    with SessionLocal() as db, open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["date", "market_id", "crop_id", "price"])
        w.writerows(rows(db))


if __name__ == "__main__":
    main(sys.argv[1])
