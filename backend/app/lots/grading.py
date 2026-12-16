"""Grading seam. P3 (Mahir) replaces the body of grade() with the ONNX model; the signature and result
shapes stay (architecture.md section 6):
  {"kind": "graded", "grade", "confidence", "probabilities", "crop_check", "photo_quality", "checks", "model_version"}
  {"kind": "needs_review", ..same fields.., "reason": "crop_mismatch|low_confidence", "suggestion": "A|B|C"}
  {"kind": "photo_issue", "issue": "photo_too_blurry|photo_too_dark_or_bright" (the router adds "photo_unreadable" if grade() raises), "model_version"}
Order of work: decode and quality gate, then the ONNX model if GRADER_MODEL_PATH points at a good file (else the colour rules), then the crop
and confidence rules.
"""
import logging

from app.lots import heuristic, onnx_model, quality

log = logging.getLogger(__name__)
CONF_MIN = 0.70  # a grade below this confidence goes to the hub agent for review (ml/grading/README.md)


def _result(probs: dict, declared: str, predicted: str | None, crop_conf: float | None, q: dict, checks: list,
            version: str) -> dict:
    top = max("BAC", key=probs.get)  # "BAC": on an exact tie the suggestion is B, the middle grade
    out = {"confidence": probs[top], "probabilities": probs,
           "crop_check": {"declared": declared, "predicted": predicted, "confidence": crop_conf},
           "photo_quality": q, "checks": checks, "model_version": version}
    if predicted is not None and predicted != declared:
        reason = "crop_mismatch"
    elif probs[top] < CONF_MIN:
        reason = "low_confidence"
    else:
        return {"kind": "graded", "grade": top, **out}
    return {"kind": "needs_review", "grade": None, "reason": reason, "suggestion": top, **out}


def grade(photo_bytes: bytes, declared_crop: str) -> dict:
    img = quality.load(photo_bytes)  # raises on a file that is not a real JPEG: the router turns that into photo_unreadable
    q = quality.measure(img)
    log.info("photo quality blur=%.1f brightness=%.1f", q["blur"], q["brightness"])  # numbers for calibrating the gate
    bad = quality.issue(q)
    if bad:
        return {"kind": "photo_issue", "issue": bad, "model_version": "quality-1"}
    model = onnx_model.load()
    if model:
        grades, crops = onnx_model.predict(model, img)
        pred = max(crops, key=crops.get)
        return _result(grades, declared_crop, pred, crops[pred], q, [], model.version)  # shortcut: the model gives no per-check outputs, so checks is empty
    h = heuristic.grade_heuristic(quality.small(img), declared_crop)
    # the heuristic cannot recognise a crop, so crop_check.predicted is None (not a made-up match)
    return _result(h["probabilities"], declared_crop, None, None, q, h["checks"], heuristic.VERSION)
