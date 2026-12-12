from datetime import date

import pytest
from sqlalchemy.exc import IntegrityError

from app import db
from app.models import GradePrice
from app.seed import seed


def test_grade_price_margin_must_be_600_poisha():
    with db.SessionLocal() as s:
        s.add(GradePrice(crop_id="tomato", grade="A", date=date(2030, 1, 1),
                         farmer_price_poisha=4000, buyer_price_poisha=4500))
        with pytest.raises(IntegrityError):
            s.commit()


def test_seed_twice_changes_nothing():
    with db.SessionLocal() as s:
        seed(s)
        assert s.query(GradePrice).count() == 9
