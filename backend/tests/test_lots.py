import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import db as app_db
from app.errors import ApiError
from app.lots import grading
from app.lots.state import ALLOWED, move
from app.main import app
from app.models import AuditLog, GradeResult, Lot

client = TestClient(app)
AGENT1, AGENT2, FARMER, ADMIN = "+8801700000002", "+8801700000003", "+8801711000101", "+8801700000001"
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100
CID = "11111111-aaaa-4bbb-8ccc-000000000001"


def hdr(phone):
    code = client.post("/api/v1/auth/otp/request", json={"phone": phone}).json()["demoCode"]
    tok = client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": code}).json()["token"]
    return {"Authorization": f"Bearer {tok}"}


def post_lot(h, cid=CID, farmer="F-101", crop="tomato", kg="12.5", photo=JPEG, key=None):
    return client.post("/api/v1/lots", headers={**h, "Idempotency-Key": key or cid},
                       data={"clientLotId": cid, "farmerId": farmer, "crop": crop, "kg": kg},
                       files={"photo": ("p.jpg", photo, "image/jpeg")})


def rows(model):
    with app_db.SessionLocal() as s:
        return s.scalars(select(model)).all()


def test_create_grades_and_replay_returns_same_lot():
    h = hdr(AGENT1)
    r = post_lot(h)
    assert r.status_code == 201
    assert r.json() == {"id": "L-1001", "state": "graded", "status": "graded"}
    again = post_lot(h)
    assert again.status_code == 200 and again.json() == r.json()
    lots = rows(Lot)
    assert len(lots) == 1 and lots[0].weight_g == 12500 and lots[0].grade == "B"
    assert [a.action for a in rows(AuditLog)] == ["lot.create", "lot.graded"]


def test_second_lot_gets_next_id():
    h = hdr(AGENT1)
    post_lot(h)
    assert post_lot(h, cid=CID[:-1] + "2").json()["id"] == "L-1002"


def test_next_id_skips_a_gap_never_collides():
    from app.db import next_id
    with app_db.SessionLocal() as s:
        for lid in ("L-1001", "L-1003"):  # L-1002 deleted: a count would reuse it and collide with L-1003
            s.add(Lot(id=lid, client_lot_id="gap-" + lid, hub_id="H-1", farmer_id="F-101",
                      crop_id="tomato", weight_g=1000, state="listed"))
        s.commit()
        assert next_id(s, Lot, "L", 1001) == "L-1004"


def test_key_must_equal_client_lot_id():
    assert post_lot(hdr(AGENT1), key="other-key-12345").json()["error"]["code"] == "idempotency_key_mismatch"


@pytest.mark.parametrize("kw,status,code", [
    ({"photo": b"GIF89a"}, 400, "photo_not_jpeg"),
    ({"photo": JPEG + b"0" * (5 * 1024 * 1024)}, 413, "photo_too_large"),
    ({"kg": "0"}, 422, "invalid_kg"), ({"kg": "-3"}, 422, "invalid_kg"), ({"kg": "nan"}, 422, "invalid_kg"),
    ({"kg": "abc"}, 422, "invalid_kg"), ({"kg": "1e999999"}, 422, "invalid_kg"), ({"kg": "6000"}, 422, "invalid_kg"),
    ({"crop": "potato"}, 422, "unknown_crop"),
    ({"farmer": "F-999"}, 422, "unknown_farmer"),
    ({"farmer": "F-117"}, 422, "unknown_farmer"),  # real farmer, but another hub's
])
def test_bad_input_rejected_and_nothing_saved(kw, status, code):
    r = post_lot(hdr(AGENT1), **kw)
    assert (r.status_code, r.json()["error"]["code"]) == (status, code)
    assert rows(Lot) == []


def test_missing_field_uses_error_shape():
    r = client.post("/api/v1/lots", headers={**hdr(AGENT1), "Idempotency-Key": CID}, data={"clientLotId": CID})
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"


def test_only_hub_agents_create():
    assert post_lot(hdr(FARMER)).status_code == 403
    assert post_lot(hdr(ADMIN)).status_code == 403
    assert client.post("/api/v1/lots").status_code == 401


def test_blurry_photo_leaves_lot_recorded_and_replay_repeats_issue(monkeypatch):
    monkeypatch.setattr(grading, "grade", lambda b, c: {"kind": "photo_issue", "issue": "photo_too_blurry",
                                                         "model_version": "t"})
    h = hdr(AGENT1)
    body = {"id": "L-1001", "state": "recorded", "status": "waiting", "photoIssue": "photo_too_blurry"}
    assert post_lot(h).json() == body
    assert post_lot(h).json() == body


def low_conf(b, c):
    return {"kind": "needs_review", "grade": None, "confidence": 0.5, "probabilities": {"A": .3, "B": .5, "C": .2},
            "reason": "low_confidence", "suggestion": "B", "model_version": "t"}


def test_review_flow_and_audit(monkeypatch):
    monkeypatch.setattr(grading, "grade", low_conf)
    h = hdr(AGENT1)
    assert post_lot(h).json()["state"] == "needs_review"
    r = client.post("/api/v1/lots/L-1001/review", headers=h, json={"grade": "A", "reason": "looks fresh"})
    assert r.status_code == 200 and r.json()["state"] == "graded"
    got = client.get("/api/v1/lots/L-1001", headers=h).json()
    assert got["grade"] == "A" and got["gradeResult"]["decidedBy"] == "agent"
    assert [a.action for a in rows(AuditLog)] == ["lot.create", "lot.needs_review", "lot.review"]
    assert len(rows(GradeResult)) == 2
    again = client.post("/api/v1/lots/L-1001/review", headers=h, json={"grade": "C", "reason": "x"})
    assert again.status_code == 409 and again.json()["error"]["code"] == "illegal_transition"


def test_review_validates_body(monkeypatch):
    monkeypatch.setattr(grading, "grade", low_conf)
    h = hdr(AGENT1)
    post_lot(h)
    for bad in ({"grade": "D", "reason": "x"}, {"grade": "A", "reason": ""}, {"grade": "A"}):
        assert client.post("/api/v1/lots/L-1001/review", headers=h, json=bad).status_code == 422


def test_other_hub_and_wrong_roles_are_blocked(monkeypatch):
    monkeypatch.setattr(grading, "grade", low_conf)
    h1, h2 = hdr(AGENT1), hdr(AGENT2)
    post_lot(h1)
    assert client.get("/api/v1/lots/L-1001", headers=h2).status_code == 403
    assert client.post("/api/v1/lots/L-1001/review", headers=h2, json={"grade": "A", "reason": "x"}).status_code == 403
    assert client.get("/api/v1/lots/L-1001", headers=hdr(FARMER)).status_code == 403
    assert client.get("/api/v1/lots/L-1001", headers=hdr(ADMIN)).status_code == 200
    assert client.get("/api/v1/lots/L-9999", headers=h1).status_code == 404
    assert rows(Lot)[0].state == "needs_review"  # untouched


def test_kg_rounds_half_up_to_grams():
    assert post_lot(hdr(AGENT1), kg="10.0005").status_code == 201
    assert rows(Lot)[0].weight_g == 10001  # 10000.5 g rounds up, matching orders (ADR-2)


def test_unknown_route_uses_the_error_shape():
    r = client.get("/api/v1/does-not-exist")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "not_found"


def test_same_client_id_in_two_hubs_makes_two_lots():
    post_lot(hdr(AGENT1))
    assert post_lot(hdr(AGENT2), farmer="F-117").status_code == 201
    assert len(rows(Lot)) == 2


def lot_in(state):
    return Lot(id="L-1", client_lot_id="x", hub_id="H-1", farmer_id="F-101", crop_id="tomato", weight_g=1, state=state)


@pytest.mark.parametrize("src,dst", [(s, d) for s in ALLOWED for d in ALLOWED if d not in ALLOWED[s]])
def test_every_move_not_in_the_table_is_409(src, dst):
    with app_db.SessionLocal() as s:
        lot = lot_in(src)
        with pytest.raises(ApiError) as e:
            move(s, lot, dst, None, "t")
        assert (e.value.status, e.value.code) == (409, "illegal_transition") and lot.state == src
        assert s.new == set() or all(not isinstance(o, AuditLog) for o in s.new)


def test_allowed_move_writes_audit_row():
    with app_db.SessionLocal() as s:
        lot = lot_in("graded")
        move(s, lot, "listed", None, "lot.publish")
        s.flush()
        a = s.scalars(select(AuditLog)).one()
        assert (a.action, a.before, a.after) == ("lot.publish", {"state": "graded"}, {"state": "listed"})


@pytest.mark.parametrize("src,dst", [("recorded", "listed"), ("needs_review", "listed"), ("graded", "paid"),
                                     ("listed", "delivered"), ("delivered", "listed"), ("paid", "withdrawn"),
                                     ("withdrawn", "graded"), ("picked", "withdrawn")])
def test_pinned_forbidden_moves(src, dst):
    assert dst not in ALLOWED[src]


def test_happy_path_chain_is_allowed():
    chain = ["recorded", "graded", "listed", "allocated", "picked", "delivered", "paid"]
    assert all(b in ALLOWED[a] for a, b in zip(chain, chain[1:]))


def test_grader_crash_keeps_lot_recorded_not_500(monkeypatch):
    def boom(b, c):
        raise RuntimeError("cannot decode")
    monkeypatch.setattr(grading, "grade", boom)
    r = post_lot(hdr(AGENT1))
    assert r.status_code == 201
    assert r.json() == {"id": "L-1001", "state": "recorded", "status": "waiting", "photoIssue": "photo_unreadable"}
    assert len(rows(Lot)) == 1


def test_photo_is_kept_in_the_database_and_comes_back_unchanged():
    from app.models import LotPhoto
    h = hdr(AGENT1)
    photo = JPEG + b"A" * 50
    r = post_lot(h, photo=photo)
    assert r.status_code == 201
    got = client.get(f"/api/v1/lots/{r.json()['id']}/photo", headers=h)
    assert got.status_code == 200 and got.content == photo
    assert got.headers["content-type"] == "image/jpeg"
    assert len(rows(LotPhoto)) == 1


def test_retake_replaces_the_photo_in_the_database():
    from app.models import LotPhoto
    h = hdr(AGENT1)
    lot_id = post_lot(h).json()["id"]
    new = JPEG + b"B" * 50
    r = client.post(f"/api/v1/lots/{lot_id}/photo", headers=h, files={"photo": ("p.jpg", new, "image/jpeg")})
    assert r.status_code == 200
    assert client.get(f"/api/v1/lots/{lot_id}/photo", headers=h).content == new
    assert len(rows(LotPhoto)) == 1
