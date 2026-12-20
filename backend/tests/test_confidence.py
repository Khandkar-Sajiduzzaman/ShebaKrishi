"""Policy, quality gate, ONNX smoke check and authenticated human-review integration."""
import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageFilter

from app.lots import grading, gradcam, quality, storage
from app.main import app

pytestmark = pytest.mark.real_grader
client = TestClient(app)
APPLE = [0.01, 0.01, 0.01, 0.96, 0.01]
CID = "11111111-bbbb-4bbb-8ccc-000000000011"


def jpeg(blur=False, dark=False):
    rng = np.random.default_rng(10)
    pixels = rng.integers(40, 210, size=(224, 224, 3), dtype=np.uint8)
    img = Image.fromarray(pixels)
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(10))
    if dark:
        img = Image.fromarray(np.full((224, 224, 3), 15, dtype=np.uint8))
    b = io.BytesIO()
    img.save(b, format="JPEG", quality=95)
    return b.getvalue()


def hdr(phone="+8801700000002"):
    code = client.post("/api/v1/auth/otp/request", json={"phone": phone}).json()["demoCode"]
    token = client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": code}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def create(h, photo, crop="apple"):
    return client.post("/api/v1/lots", headers={**h, "Idempotency-Key": CID},
                       data={"clientLotId": CID, "farmerId": "F-101", "crop": crop, "kg": "10"},
                       files={"photo": ("lot.jpg", photo, "image/jpeg")})


@pytest.mark.parametrize("gp,cp,declared,kind,reason", [
    ([.91, .07, .02], APPLE, "apple", "graded", None),
    ([.48, .46, .06], APPLE, "apple", "needs_review", "ab_ambiguous"),
    ([.04, .06, .90], APPLE, "apple", "graded", None),
    ([.90, .07, .03], APPLE, "tomato", "needs_review", "crop_mismatch"),
    ([.90, .07, .03], [.01,.01,.01,.01,.96], "apple", "needs_review", "crop_mismatch"),
    ([.90, .07, .03], [.1,.1,.1,.6,.1], "apple", "needs_review", "low_confidence"),
    ([.65, .30, .05], APPLE, "apple", "graded", None),
    ([.53, .45, .02], APPLE, "apple", "needs_review", "ab_ambiguous"),
    ([.49, .28, .23], APPLE, "apple", "needs_review", "ab_ambiguous"),
    ([.55, .40, .05], APPLE, "apple", "needs_review", "ab_ambiguous"),
    ([.55, .30, .15], APPLE, "apple", "graded", None),
    ([.549, .30, .151], APPLE, "apple", "needs_review", "ab_ambiguous"),
    ([.30, .55, .15], APPLE, "apple", "graded", None),
    ([.30, .549, .151], APPLE, "apple", "needs_review", "ab_ambiguous"),
    ([.70, .15, .15], APPLE, "apple", "graded", None),
    ([.03, .95, .02], APPLE, "apple", "graded", None),
    # Close losing A/B scores don't trigger review if C is first.
    ([.15, .15, .70], APPLE, "apple", "graded", None),
    ([.03, .48, .49], APPLE, "apple", "graded", None),
    ([.49, .03, .48], APPLE, "apple", "graded", None),
    ([.03, .49, .48], APPLE, "apple", "graded", None),
])
def test_grade_policy(gp, cp, declared, kind, reason):
    r = grading.decide(gp, cp, declared, {})
    assert r["kind"] == kind and r.get("reason") == reason
    assert r["grade"] is None if kind == "needs_review" else r["grade"] in grading.GRADES
    assert r["probabilities"] == dict(zip(grading.GRADES, gp))
    assert r["confidence"] == max(gp)


@pytest.mark.parametrize("gp", [[.5,.5,.1], [float("nan"),.5,.5], [-.1,.5,.6], [.5,.5]])
def test_bad_probabilities_rejected(gp):
    with pytest.raises(ValueError):
        grading.decide(gp, APPLE, "apple", {})


def test_quality_gate_runs_before_model(monkeypatch):
    def should_not_run(img):
        pytest.fail("Inference ran on rejected photo")
    monkeypatch.setattr(grading, "_predict", should_not_run)
    assert grading.grade(jpeg(blur=True), "apple")["issue"] == "photo_too_blurry"
    assert grading.grade(jpeg(dark=True), "apple")["issue"] == "photo_too_dark_or_bright"


def test_model_failure_is_not_a_fake_grade(monkeypatch):
    def unavailable(img):
        raise RuntimeError("no model")
    monkeypatch.setattr(grading, "_predict", unavailable)
    r = grading.grade(jpeg(), "apple")
    assert r["kind"] == "needs_review" and r["reason"] == "model_unavailable"
    assert r["grade"] is None and r["probabilities"] is None


def test_human_review_blocks_publish_and_retains_ai_evidence(tmp_path, monkeypatch):
    monkeypatch.setattr(storage.store, "root", tmp_path)
    monkeypatch.setattr(grading, "_predict", lambda img: ([.48,.46,.06], APPLE))
    photo = jpeg()
    h = hdr()
    r = create(h, photo)
    assert r.status_code == 201 and r.json()["state"] == "needs_review"
    url = "/api/v1/lots/" + r.json()["id"]
    assert client.post(url + "/publish", headers=h).status_code == 409
    assert client.get(url + "/photo", headers=h).content == photo
    other_hub = hdr("+8801700000003")
    assert client.get(url + "/photo", headers=other_hub).status_code == 403
    assert client.get(url + "/photo").status_code == 401
    evidence = {"heatmaps": [{"grade": "A"}, {"grade": "B"}]}
    monkeypatch.setattr(gradcam, "generate", lambda data, p: evidence)
    assert client.get(url + "/gradcam", headers=h).json() == evidence
    assert client.get(url + "/gradcam", headers=other_hub).status_code == 403
    assert client.get(url + "/gradcam").status_code == 401
    def unavailable(*args):
        raise ValueError("Explanation unavailable")
    monkeypatch.setattr(gradcam, "generate", unavailable)
    assert client.get(url + "/gradcam", headers=h).status_code == 503
    before = client.get(url, headers=h).json()
    assert before["grade"] is None and before["aiGradeResult"]["probabilities"]["A"] == .48
    assert before["aiGradeResult"]["reason"] == "ab_ambiguous"
    assert client.post(url + "/review", headers=h, json={"grade":"B","reason":"  "}).status_code == 422
    assert client.post(url + "/review", headers=h, json={"grade":"B","reason":"Minor bruising"}).status_code == 200
    assert client.get(url + "/gradcam", headers=h).status_code == 409
    after = client.get(url, headers=h).json()
    assert after["grade"] == "B" and after["gradeResult"]["decidedBy"] == "agent"
    assert after["aiGradeResult"] == before["aiGradeResult"]
    assert client.post(url + "/publish", headers=h).json()["state"] == "listed"


def test_actual_v1_onnx_if_installed():
    import os
    from pathlib import Path
    path = Path(os.environ.get("GRADER_MODEL_PATH", grading.MODEL_PATH))
    if not path.is_file():
        pytest.skip("V1 binary is intentionally not committed")
    g, c = grading._predict(quality.load(jpeg()))
    assert g.shape == (3,) and c.shape == (5,)
    assert np.isclose(g.sum(), 1) and np.isclose(c.sum(), 1)
    assert np.isfinite(g).all() and np.isfinite(c).all()


def test_actual_v1_gradcam_if_installed():
    import base64
    from pathlib import Path
    if not Path(grading.model_path()).is_file():
        pytest.skip("V1 binary is intentionally not committed")
    photo = jpeg()
    gp, _ = grading._predict(quality.load(photo))
    p = dict(zip(grading.GRADES, map(float, gp)))
    result = gradcam.generate(photo, p)
    assert result["method"] == "Grad-CAM" and result["featureResolution"] == [7, 7]
    assert [m["grade"] for m in result["heatmaps"]] == [grading.GRADES[i] for i in np.argsort(-gp, kind="stable")[:2]]
    assert any(m["hasSignal"] for m in result["heatmaps"])
    for m in result["heatmaps"]:
        if m["hasSignal"]:
            img = Image.open(io.BytesIO(base64.b64decode(m["pngBase64"])))
            assert img.size == (224, 224) and img.format == "PNG"
    with pytest.raises(ValueError, match="stored V1 prediction"):
        gradcam.generate(photo, {"A": 1, "B": 0, "C": 0})


def test_gradcam_no_invented_signal():
    assert gradcam._overlay(Image.new("RGB", (224, 224)), np.zeros((576, 7, 7)), np.ones(576)) == (None, False)


def test_actual_v1_gradcam_api_if_installed(tmp_path, monkeypatch):
    from pathlib import Path
    if not Path(grading.model_path()).is_file():
        pytest.skip("V1 binary is intentionally not committed")
    monkeypatch.setattr(storage.store, "root", tmp_path)
    photo = jpeg()
    _, cp = grading._predict(quality.load(photo))
    predicted = grading.CROPS[int(cp.argmax())]
    declared = next(c for c in ("apple", "tomato") if c != predicted)
    h = hdr()
    r = create(h, photo, declared)
    assert r.status_code == 201 and r.json()["state"] == "needs_review"
    url = "/api/v1/lots/" + r.json()["id"]
    ai = client.get(url, headers=h).json()["aiGradeResult"]
    exp = client.get(url + "/gradcam", headers=h)
    assert exp.status_code == 200
    assert exp.headers["Cache-Control"] == "no-store"
    maps = exp.json()["heatmaps"]
    assert len(maps) == 2
    assert [m["grade"] for m in maps] == sorted(grading.GRADES, key=lambda g: -ai["probabilities"][g])[:2]
    assert all(m["probability"] == ai["probabilities"][m["grade"]] for m in maps)

@pytest.mark.parametrize("gp, accepted", [
    ([.70,.25,.05], "A"), ([.20,.75,.05], "B"), ([.15,.15,.70], "C"),
    ([.55,.30,.15], "A"), ([.30,.55,.15], "B"),
    ([.03,.48,.49], "C"), ([.49,.03,.48], "A"),
])
def test_auto_grade_does_not_require_review(tmp_path, monkeypatch, gp, accepted):
    monkeypatch.setattr(storage.store, "root", tmp_path)
    monkeypatch.setattr(grading, "_predict", lambda img: (gp, APPLE))
    h=hdr()
    r=create(h,jpeg())
    assert r.status_code==201 and r.json()["state"]=="graded"
    url="/api/v1/lots/"+r.json()["id"]
    assert client.get(url,headers=h).json()["grade"]==accepted
    assert client.get(url+"/gradcam",headers=h).status_code==409
