"""V1 ONNX inference and the selective grade policy. No model => manual review, never a fake grade."""
import hashlib
import logging
import os
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

from . import quality

log = logging.getLogger(__name__)
GRADES = ("A", "B", "C")
CROPS = ("tomato", "mango", "papaya", "apple", "other")
MODEL_VERSION = "mobilenetv3-small-v1"
MODEL_PATH = Path(__file__).resolve().parents[2] / "models" / "grader.onnx"
# 0.25 was selected on the original V1 validation split for A/B; it applies to every close pair because a
# rotten (C) lot passed as A or B is the worst mistake. Numbers: docs/grading-confidence.md
MARGIN_MIN, CROP_MIN = 0.25, 0.70
MODEL_SHA256 = "ceef41807e2cc8c9cfac1cb53eba7dcb55bf7a45a30ef81b2ec083e0cb1591d3"
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def model_path():
    return str(Path(os.environ.get("GRADER_MODEL_PATH", str(MODEL_PATH))).resolve())


def model_bytes(path):
    data = Path(path).read_bytes()
    if hashlib.sha256(data).hexdigest() != MODEL_SHA256:
        raise ValueError("Expected the original V1 ONNX model; hash mismatch")
    return data


@lru_cache(maxsize=1)
def _session(path: str):
    import onnxruntime as ort

    return ort.InferenceSession(model_bytes(path), providers=["CPUExecutionProvider"])


def prepare_input(img: Image.Image):
    resized = img.resize((224, 224), Image.Resampling.BILINEAR)
    x = np.asarray(resized, dtype=np.float32) / 255.0
    return resized, np.ascontiguousarray(((x - MEAN) / STD).transpose(2, 0, 1)[None])


def _predict(img: Image.Image):
    sess = _session(model_path())
    # V1 ONNX already contains temperature-scaled grade probabilities.
    _, x = prepare_input(img)
    g, c = sess.run(["grade_probs", "crop_probs"], {"image": x})
    if g.shape != (1, len(GRADES)) or c.shape != (1, len(CROPS)):
        raise ValueError("Unexpected V1 ONNX output shape")
    return g[0], c[0]


def _probabilities(values, size):
    p = np.asarray(values, dtype=np.float64)
    if (p.shape != (size,) or not np.isfinite(p).all() or
            (p < 0).any() or (p > 1).any() or not np.isclose(p.sum(), 1, atol=1e-4)):
        raise ValueError("Invalid probability vector")
    return p


def decide(grade_probs, crop_probs, declared_crop, q):
    """Return exactly the existing API grade() result shape. Grades are model suggestions until accepted."""
    gp = _probabilities(grade_probs, len(GRADES))
    cp = _probabilities(crop_probs, len(CROPS))
    top, second = np.argsort(-gp, kind="stable")[:2]
    ci = int(cp.argmax())
    suggestion = GRADES[top]
    confidence = float(gp[top])
    margin = confidence - float(gp[second])
    crop = CROPS[ci]
    crop_conf = float(cp[ci])
    result = {
        "kind": "graded", "grade": suggestion, "confidence": confidence,
        "probabilities": dict(zip(GRADES, map(float, gp))),
        "crop_check": {"declared": declared_crop, "predicted": crop, "confidence": crop_conf},
        "photo_quality": q, "checks": [], "model_version": MODEL_VERSION,
    }
    # Never accept the 'other' class or an uncertain/mismatched crop.
    if crop == "other" or crop != declared_crop:
        reason = "crop_mismatch"
    elif crop_conf < CROP_MIN:
        reason = "low_confidence"
    elif margin + 1e-8 < MARGIN_MIN:
        reason = "ab_ambiguous" if {GRADES[top], GRADES[second]} == {"A", "B"} else "close_grades"
    else:
        return result
    return {**result, "kind": "needs_review", "grade": None,
            "reason": reason, "suggestion": suggestion}


def grade(photo_bytes: bytes, declared_crop: str) -> dict:
    img = quality.load(photo_bytes)  # router maps decode failure to photo_unreadable
    if min(img.size) < 3:
        return {"kind": "photo_issue", "issue": "photo_unreadable", "model_version": "quality-1"}
    q = quality.measure(img)
    log.info("photo quality blur=%.1f brightness=%.1f", q["blur"], q["brightness"])
    if not all(np.isfinite(q[k]) for k in ("blur", "brightness")):
        return {"kind": "photo_issue", "issue": "photo_too_blurry", "model_version": "quality-1"}
    bad = quality.issue(q)
    if bad:
        return {"kind": "photo_issue", "issue": bad, "model_version": "quality-1"}
    try:
        return decide(*_predict(img), declared_crop, q)
    except Exception:
        log.exception("V1 grader unavailable; manual review required")
        return {
            "kind": "needs_review", "grade": None, "confidence": None,
            "probabilities": None, "crop_check": {"declared": declared_crop,
                                                  "predicted": None, "confidence": None},
            "photo_quality": q, "checks": [], "model_version": "unavailable",
            "reason": "model_unavailable", "suggestion": None,
        }
