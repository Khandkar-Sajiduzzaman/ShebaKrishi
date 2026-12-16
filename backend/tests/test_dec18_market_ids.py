"""Dec 18: a real DAM import reaches the hubs. DAM says "Manikgonj"; hubs say "manikganj"."""
from sqlalchemy import func, select

from app import db as app_db
from app.market.dam import parse_rows, upsert_prices
from app.models import Hub, MarketPrice

DAM_ROWS = [
    {"date": "2026-12-10", "market": "Manikgonj", "commodity": "Tomato", "price_type": "wholesale", "min": "38", "max": "42"},
    {"date": "2026-12-10", "market": "Dhaka", "commodity": "Tomato", "price_type": "wholesale", "min": "50", "max": "54"},
]


def rows_for(db, market_id):
    return db.scalar(select(func.count()).select_from(MarketPrice).where(MarketPrice.market_id == market_id))


def test_both_seeded_hubs_read_the_manikganj_market():
    with app_db.SessionLocal() as s:
        assert {h.id: h.district_market_id for h in s.scalars(select(Hub))} == {"H-1": "manikganj", "H-2": "manikganj"}


def test_dam_manikgonj_rows_land_under_the_hub_market_id():
    prices, skipped = parse_rows(DAM_ROWS)
    assert skipped == [] and {p["market_id"] for p in prices} == {"manikganj", "dhaka"}
    with app_db.SessionLocal() as s:
        upsert_prices(s, prices)
        for hub in s.scalars(select(Hub)):  # per hub, the way the farmer screen looks the market up
            assert rows_for(s, hub.district_market_id) == 1, hub.id
        assert rows_for(s, "manikgonj") == 0  # the old spelling must not appear
