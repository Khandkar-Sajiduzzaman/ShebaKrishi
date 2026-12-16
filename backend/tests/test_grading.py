"""Tests of the real grade() (not the fixed stub that conftest.py pins for the other test files)."""
import io
import json

import pytest
from PIL import Image

from app.lots import grading, quality
from tests.photos import GREEN, RED, YELLOW, fruit_jpeg
from tests.test_lots import AGENT1, client, hdr, local_store, post_lot  # noqa: F401  (local_store is an autouse fixture)

pytestmark = pytest.mark.real_grader


# --- the photo-quality gate -------------------------------------------------------------------------------------

@pytest.mark.parametrize("kw,issue", [
    ({}, None),
    ({"blur": 4}, "photo_too_blurry"),
    ({"light": 0.15}, "photo_too_dark_or_bright"),  # dark AND low-variance: must say dark, not blurry
    ({"color": (255, 255, 255), "light": 1.2}, "photo_too_dark_or_bright"),  # washed out
])
def test_gate_verdicts(kw, issue):
    assert quality.issue(quality.measure(quality.load(fruit_jpeg(**kw)))) == issue


def test_big_photos_are_measured_at_the_work_size():
    big = quality.load(fruit_jpeg(size=1600))
    assert max(quality.small(big).size) == quality.WORK_SIDE
    assert quality.issue(quality.measure(big)) is None
    assert quality.issue(quality.measure(quality.load(fruit_jpeg(size=1600, blur=6)))) == "photo_too_blurry"


def test_load_rejects_non_jpeg_and_huge_images(monkeypatch):
    png = io.BytesIO()
    Image.new("RGB", (50, 50)).save(png, "PNG")
    with pytest.raises(ValueError):
        quality.load(png.getvalue())
    monkeypatch.setattr(quality, "MAX_PIXELS", 100)
    with pytest.raises(ValueError):
        quality.load(fruit_jpeg(size=100))


def test_grade_returns_photo_issue_shape_for_a_blurry_photo():
    assert grading.grade(fruit_jpeg(blur=4), "tomato") == {
        "kind": "photo_issue", "issue": "photo_too_blurry", "model_version": "quality-1"}


def test_grade_raises_on_a_jpeg_header_with_garbage_inside():
    with pytest.raises(Exception):
        grading.grade(b"\xff\xd8\xff\xe0" + b"0" * 100, "tomato")


def test_quality_report_prints_one_line_per_photo(tmp_path, capsys):
    (tmp_path / "a.jpg").write_bytes(fruit_jpeg())
    (tmp_path / "b.jpg").write_bytes(fruit_jpeg(blur=4))
    quality.main([str(tmp_path)])
    out = capsys.readouterr().out.splitlines()
    assert [l.split("\t")[0] for l in out] == ["a.jpg", "b.jpg"] and out[1].endswith("photo_too_blurry")


# --- through the API, as a hub agent ----------------------------------------------------------------------------

def test_api_blurry_upload_stays_recorded_with_photo_issue():
    r = post_lot(hdr(AGENT1), photo=fruit_jpeg(blur=4))
    assert r.status_code == 201
    assert r.json() == {"id": "L-1001", "state": "recorded", "status": "waiting", "photoIssue": "photo_too_blurry"}


def test_api_garbage_jpeg_is_photo_unreadable_not_500():
    r = post_lot(hdr(AGENT1), photo=b"\xff\xd8\xff\xe0" + b"0" * 100)
    assert r.status_code == 201 and r.json()["photoIssue"] == "photo_unreadable"


# --- the colour-rule grader (heuristic-1) -----------------------------------------------------------------------

@pytest.mark.parametrize("crop,color,spots,kind,grade", [
    ("tomato", RED, 0.0, "graded", "A"),
    ("tomato", RED, 0.10, "graded", "B"),
    ("tomato", RED, 0.25, "graded", "C"),
    ("tomato", RED, 0.06, "needs_review", None),  # between A and B: too close to call, the agent decides
    ("tomato", GREEN, 0.0, "graded", "C"),         # unripe green tomato
    ("mango", YELLOW, 0.0, "graded", "A"),
])
def test_heuristic_grades(crop, color, spots, kind, grade):
    r = grading.grade(fruit_jpeg(color, spots=spots), crop)
    assert (r["kind"], r.get("grade")) == (kind, grade)
    assert r["model_version"] == "heuristic-1"


def test_heuristic_result_shape_and_json_safe():
    r = grading.grade(fruit_jpeg(RED), "tomato")
    assert set(r) == {"kind", "grade", "confidence", "probabilities", "crop_check", "photo_quality", "checks", "model_version"}
    assert abs(sum(r["probabilities"].values()) - 1) < 1e-3 and r["confidence"] == r["probabilities"][r["grade"]]
    assert r["crop_check"] == {"declared": "tomato", "predicted": None, "confidence": None}  # it cannot check the crop
    assert [c["key"] for c in r["checks"]] == ["grade.colour", "grade.bruise"]
    json.dumps(r)  # the router stores this in JSON columns: no numpy numbers allowed


def test_needs_review_shape_has_reason_and_suggestion():
    r = grading.grade(fruit_jpeg(RED, spots=0.06), "tomato")
    assert r["reason"] == "low_confidence" and r["suggestion"] == "A" and r["grade"] is None


def test_unknown_crop_asks_for_review_instead_of_guessing():
    r = grading.grade(fruit_jpeg(RED), "potato")
    assert (r["kind"], r["reason"], r["suggestion"]) == ("needs_review", "low_confidence", "B")


def test_api_real_grade_end_to_end():
    h = hdr(AGENT1)
    assert post_lot(h, photo=fruit_jpeg(RED)).json() == {"id": "L-1001", "state": "graded", "status": "graded"}
    got = client.get("/api/v1/lots/L-1001", headers=h).json()
    gr = got["gradeResult"]
    assert got["grade"] == "A" and gr["modelVersion"] == "heuristic-1" != "stub-0"
    assert gr["cropCheck"]["predicted"] is None and gr["photoQuality"]["blur"] > quality.BLUR_MIN
    assert gr["probabilities"]["A"] == gr["confidence"] and 0 < gr["confidence"] <= 1  # fractions, not percent


def test_api_borderline_photo_goes_to_needs_review_then_agent_decides():
    h = hdr(AGENT1)
    assert post_lot(h, photo=fruit_jpeg(RED, spots=0.06)).json()["state"] == "needs_review"
    got = client.get("/api/v1/lots/L-1001", headers=h).json()
    assert got["grade"] is None and got["gradeResult"]["reason"] == "low_confidence"
    assert client.post("/api/v1/lots/L-1001/review", headers=h, json={"grade": "B", "reason": "two spots"}).json()["state"] == "graded"
