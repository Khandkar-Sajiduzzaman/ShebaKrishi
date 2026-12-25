"""A farmer says "I want to sell"; their own hub sees it until the crop arrives."""
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app import clock
from app import db as app_db
from app.main import app
from app.models import AuditLog, Lot, SellRequest
from tests.test_lots import ADMIN, AGENT1, AGENT2, FARMER, hdr, post_lot, rows

client = TestClient(app)
MINE, HUB = "/api/v1/farmers/me/sell-requests", "/api/v1/hubs/me/sell-requests"
AMENA = "+8801711000102"


def put(h, crop="tomato", kg=80):
    return client.put(f"{MINE}/{crop}", json={"kg": kg}, headers=h)


def get(url, h):
    r = client.get(url, headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def change(model, key, **values):
    with app_db.SessionLocal() as s:
        row = s.get(model, key)
        for k, v in values.items():
            setattr(row, k, v)
        s.commit()


def age(**ago):
    with app_db.SessionLocal() as s:
        told = s.get(SellRequest, ("F-101", "tomato")).told_at
    change(SellRequest, ("F-101", "tomato"), told_at=told - timedelta(**ago))


def test_farmer_tells_their_hub_and_a_second_tap_corrects_the_first():
    h = hdr(FARMER)
    assert put(h).json() == {"crop": "tomato", "kg": 80}
    assert put(h, kg=120).status_code == 200
    assert get(MINE, h) == [{"crop": "tomato", "kg": 120}]
    assert get(HUB, hdr(AGENT1)) == [{
        "farmer": {"id": "F-101", "en": "Rahim Uddin", "bn": "রহিম উদ্দিন", "village": "Saturia"},
        "phone": FARMER, "crop": "tomato", "kg": 120, "date": clock.today().isoformat()}]
    assert [a.action for a in rows(AuditLog)] == ["sell.request"] * 2


def test_only_the_farmers_own_hub_sees_the_phone_number():
    h = hdr(FARMER)
    put(h)
    assert get(HUB, hdr(AGENT2)) == []
    for other in (h, hdr(ADMIN)):
        assert client.get(HUB, headers=other).status_code == 403
    assert client.get(HUB).status_code == 401


def test_farmers_cannot_see_or_cancel_each_others():
    h, amena = hdr(FARMER), hdr(AMENA)
    put(h)
    assert get(MINE, amena) == []
    assert client.delete(f"{MINE}/tomato", headers=amena).status_code == 204
    assert get(MINE, h) == [{"crop": "tomato", "kg": 80}]
    assert put(hdr(AGENT1)).status_code == 403


def test_cancel_takes_it_off_the_hub_list():
    h = hdr(FARMER)
    put(h)
    assert client.delete(f"{MINE}/tomato", headers=h).status_code == 204
    assert get(MINE, h) == get(HUB, hdr(AGENT1)) == []


def test_done_when_the_crop_arrives_and_can_be_told_again():
    h, agent = hdr(FARMER), hdr(AGENT1)
    put(h)
    put(h, crop="mango")
    age(minutes=5)
    lot = post_lot(agent).json()["id"]
    assert [r["crop"] for r in get(HUB, agent)] == ["mango"]  # only the crop that came in is done
    change(Lot, lot, state="withdrawn")  # recorded by mistake: the farmer still wants to sell
    assert {r["crop"] for r in get(MINE, h)} == {"tomato", "mango"}
    change(Lot, lot, state="listed", parent_lot_id=lot)  # the rest of a split lot was not brought in today
    assert {r["crop"] for r in get(MINE, h)} == {"tomato", "mango"}
    change(Lot, lot, parent_lot_id=None)
    with app_db.SessionLocal() as s:
        came = s.get(Lot, lot).created_at
    change(Lot, lot, created_at=came - timedelta(minutes=1))
    put(h, kg=40)
    assert {"crop": "tomato", "kg": 40} in get(MINE, h)


def test_a_week_old_request_drops_off():
    h = hdr(FARMER)
    put(h)
    age(days=8)
    assert get(MINE, h) == []
    put(h)  # the same amount again still renews it
    assert get(MINE, h) == [{"crop": "tomato", "kg": 80}]


@pytest.mark.parametrize("crop,kg", [("tomato", 0), ("tomato", 5001), ("tomato", 1.5), ("tomato", None), ("durian", 10)])
def test_bad_input_is_refused(crop, kg):
    assert put(hdr(FARMER), crop, kg).status_code == 422
    assert rows(SellRequest) == []


def test_migration_0006_builds_the_same_table_as_the_model(tmp_path, monkeypatch):
    import pathlib
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import create_engine, inspect
    from app.config import settings
    url = f"sqlite:///{(tmp_path / 'm.db').as_posix()}"
    monkeypatch.setattr(settings, "database_url", url)
    root = pathlib.Path(__file__).parents[1]
    cfg = Config()
    cfg.set_main_option("script_location", str(root / "migrations"))
    command.upgrade(cfg, "head")
    eng = create_engine(url)
    made = {c["name"]: c["nullable"] for c in inspect(eng).get_columns("sell_requests")}
    assert made == {c.name: c.nullable for c in SellRequest.__table__.columns}
    eng.dispose()
