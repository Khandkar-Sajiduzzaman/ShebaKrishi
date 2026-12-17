"""Tests of the real grade() (not the fixed stub that conftest.py pins for the other test files)."""
import io

import pytest
from PIL import Image

from app.lots import grading, quality
from tests.photos import fruit_jpeg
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
