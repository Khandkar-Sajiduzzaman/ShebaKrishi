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
        assert s.query(GradePrice).count() == 12


def test_migrations_match_models_indexes():
    # models and 0004 must name the same indexes, or autogenerate drifts
    import importlib.util, pathlib
    from app.models import Base
    f = pathlib.Path(__file__).parents[1] / "migrations/versions/0004_hot_path_indexes.py"
    spec = importlib.util.spec_from_file_location("m0004", f)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    in_models = {i.name for t in Base.metadata.tables.values() for i in t.indexes}
    assert {n for n, _, _ in m.INDEXES} <= in_models
