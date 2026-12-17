"""Grading seam. P3 (Mahir) replaces the body of grade() with the ONNX model; the signature and result
shapes stay (architecture.md section 6):
  {"kind": "graded", "grade", "confidence", "probabilities", "crop_check", "photo_quality", "checks", "model_version"}
  {"kind": "needs_review", ..same fields.., "reason": "crop_mismatch|low_confidence", "suggestion": "A|B|C"}
  {"kind": "photo_issue", "issue": "photo_too_blurry|photo_too_dark_or_bright" (the router adds "photo_unreadable" if grade() raises), "model_version"}
"""
import logging

from app.lots import quality

log = logging.getLogger(__name__)


def grade(photo_bytes: bytes, declared_crop: str) -> dict:
    img = quality.load(photo_bytes)  # raises on a file that is not a real JPEG: the router turns that into photo_unreadable
    q = quality.measure(img)
    log.info("photo quality blur=%.1f brightness=%.1f", q["blur"], q["brightness"])  # numbers for calibrating the gate
    bad = quality.issue(q)
    if bad:
        return {"kind": "photo_issue", "issue": bad, "model_version": "quality-1"}
    # STUB: fixed answer so the demo path runs before the grader lands. model_version marks it as fake.
    return {"kind": "graded", "grade": "B", "confidence": 0.75, "probabilities": {"A": 0.15, "B": 0.75, "C": 0.10},
            "crop_check": {"declared": declared_crop, "predicted": declared_crop, "confidence": 1.0},
            "photo_quality": q, "checks": [], "model_version": "stub-0"}
