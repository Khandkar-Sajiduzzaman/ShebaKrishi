"""Grading seam. P3 (Mahir) replaces the body of grade() with the ONNX model; the signature and result
shapes stay (architecture.md section 6):
  {"kind": "graded", "grade", "confidence", "probabilities", "crop_check", "photo_quality", "checks", "model_version"}
  {"kind": "needs_review", ..same fields.., "reason": "crop_mismatch|low_confidence", "suggestion": "A|B|C"}
  {"kind": "photo_issue", "issue": "photo_too_blurry|photo_too_dark_or_bright" (the router adds "photo_unreadable" if grade() raises), "model_version"}
"""


def grade(photo_bytes: bytes, declared_crop: str) -> dict:
    # STUB: fixed answer so the demo path runs before the model lands. model_version marks it as fake.
    return {"kind": "graded", "grade": "B", "confidence": 0.75, "probabilities": {"A": 0.15, "B": 0.75, "C": 0.10},
            "crop_check": {"declared": declared_crop, "predicted": declared_crop, "confidence": 1.0},
            "photo_quality": {"blur": None, "brightness": None}, "checks": [], "model_version": "stub-0"}
