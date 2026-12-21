"""Price lookups shared by publish, offers and crops."""
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import clock
from .models import GradePrice, PaikarQuote

MAX_AGE_DAYS = 3  # architecture.md section 6: older prices are stale


def grade_price(db: Session, crop_id: str, grade: str) -> GradePrice | None:
    """The newest GradePrice on or before today, however old it is. Buyers and publish always see the latest
    price in the database; crops.py still marks it stale when it is older than MAX_AGE_DAYS."""
    today = clock.today()
    return db.scalars(select(GradePrice).where(
        GradePrice.crop_id == crop_id, GradePrice.grade == grade, GradePrice.date <= today
    ).order_by(GradePrice.date.desc()).limit(1)).first()


def paikar_poisha(db: Session, hub_id: str, crop_id: str, on: date) -> int | None:
    """The hub's paikar quote for that day, else the latest one within 3 days before it."""
    return db.scalar(select(PaikarQuote.price_poisha).where(
        PaikarQuote.hub_id == hub_id, PaikarQuote.crop_id == crop_id,
        PaikarQuote.date <= on, PaikarQuote.date >= on - timedelta(days=MAX_AGE_DAYS)
    ).order_by(PaikarQuote.date.desc(), PaikarQuote.id.desc()).limit(1))
