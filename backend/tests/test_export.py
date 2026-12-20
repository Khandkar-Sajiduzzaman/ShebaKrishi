from app import db
from app.market.dam import parse_rows, upsert_prices
from app.market.export import rows
from tests.test_dam import ROWS


def test_export_rows_are_one_wholesale_price_per_day():
    prices, _ = parse_rows(ROWS)
    with db.SessionLocal() as s:
        upsert_prices(s, prices)
        out = rows(s)
    assert out == [("2026-12-10", "dhaka", "mango", 6200), ("2026-12-10", "dhaka", "tomato", 4000)]
