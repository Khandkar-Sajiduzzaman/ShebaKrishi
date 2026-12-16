from datetime import date

from app import db
from app.market.dam import parse_rows, to_poisha, upsert_prices
from app.models import MarketPrice

ROWS = [
    {"date": "2026-12-10", "market": "Dhaka", "commodity": "Tomato", "price_type": "wholesale", "min": "38", "max": "42"},
    {"date": "2026-12-10", "market": "Dhaka", "commodity": "Tomato", "price_type": "retail", "min": "50", "max": "56"},
    {"date": "2026-12-10", "market": "Dhaka", "commodity": "Mango", "price_type": "wholesale", "min": "60", "max": "64"},
]


def test_to_poisha_rounds_half_up_without_float_error():
    assert to_poisha("40") == 4000
    assert to_poisha("0.005") == 1  # half a poisha rounds up
    assert to_poisha(37.125) == 3713


def test_parse_merges_wholesale_and_retail_into_one_row():
    prices, skipped = parse_rows(ROWS)
    tomato = next(p for p in prices if p["crop_id"] == "tomato")
    assert (tomato["wholesale_poisha"], tomato["retail_poisha"]) == (4000, 5300)
    assert tomato["market_id"] == "dhaka" and tomato["date"] == date(2026, 12, 10)
    assert skipped == []


def test_bad_rows_are_skipped_with_a_reason_not_crashed_on():
    bad = [dict(ROWS[0], commodity="Brinjal"), dict(ROWS[0], min="50", max="40"),
           dict(ROWS[0], min="abc"), dict(ROWS[1])]  # retail only -> no wholesale
    prices, skipped = parse_rows(bad)
    assert prices == []
    assert [r for _, r in skipped] == ["unknown_commodity", "bad_range", "bad_value", "no_wholesale"]


def test_dam_verified_commodity_names_map_cleanly():
    rows = [
        {"date": "2026-12-10", "market": "Manikgonj", "commodity": "Tomato", "price_type": "wholesale", "min": "38", "max": "42"},
        {"date": "2026-12-10", "market": "Manikgonj", "commodity": "Mango", "price_type": "wholesale", "min": "60", "max": "64"},
    ]
    prices, skipped = parse_rows(rows)
    assert skipped == []
    assert {(p["market_id"], p["crop_id"], p["wholesale_poisha"]) for p in prices} == {
        ("manikgonj", "tomato", 4000),
        ("manikgonj", "mango", 6200),
    }


def test_upsert_twice_changes_nothing_and_a_correction_updates():
    prices, _ = parse_rows(ROWS)
    with db.SessionLocal() as s:
        assert upsert_prices(s, prices) == (2, 0)
        assert upsert_prices(s, prices) == (0, 0)
        prices[0]["wholesale_poisha"] += 100
        assert upsert_prices(s, prices) == (0, 1)
        assert s.query(MarketPrice).count() == 2
