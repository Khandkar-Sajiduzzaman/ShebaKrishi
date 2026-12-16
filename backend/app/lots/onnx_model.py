"""The ONNX model seam. Contract (the same as ml/grading/train.py and ml/grading/export_onnx.py produce):
  input  "image"       float32 (1, 3, 224, 224)  the photo resized to 224x224 (bilinear), scaled to 0-1, then
                       (x - MEAN) / STD per colour channel
  output "grade_probs" float32 (1, 3)  probabilities for A, B, C   (softmax and temperature are INSIDE the file)
  output "crop_probs"  float32 (1, 5)  probabilities for tomato, mango, papaya, apple, other
The preprocessing below MUST match training (Photos in train.py). If you change one, change the other, or the
model sees pictures it was never trained on and every grade is quietly wrong.

The file path comes from GRADER_MODEL_PATH (env var or backend/.env). The model is loaded once, on first use. A
missing, broken or wrong-shaped file is logged and load() returns None: grading falls back to the colour rules.
Restart the server after you put a new file there.
"""
import hashlib
import logging
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

from app.config import settings

log = logging.getLogger(__name__)
GRADES, CROPS = ["A", "B", "C"], ["tomato", "mango", "papaya", "apple", "other"]
MEAN, STD = np.array([0.485, 0.456, 0.406], np.float32), np.array([0.229, 0.224, 0.225], np.float32)  # ImageNet
SIZE = 224


@dataclass
class Model:
    session: object
    version: str  # "onnx-" + first 8 hex of the file's SHA-256, so the DB shows which file graded each lot


def preprocess(img: Image.Image) -> np.ndarray:
    a = np.asarray(img.convert("RGB").resize((SIZE, SIZE), Image.BILINEAR), np.float32) / 255
    return ((a - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float32)


def _probs(session, x: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    g, c = session.run(["grade_probs", "crop_probs"], {"image": x})
    return g, c


@lru_cache(maxsize=1)
def load() -> Model | None:
    path = settings.grader_model_path
    if not path:
        log.warning("GRADER_MODEL_PATH is not set: grading with the colour rules (heuristic-1), not a model")
        return None
    try:
        file = Path(path)
        if not file.is_file():
            raise FileNotFoundError(path)
        import onnxruntime as ort
        session = ort.InferenceSession(str(file), providers=["CPUExecutionProvider"])
        # self-test with a blank picture: the outputs must be probabilities of the right size, not raw scores
        for out, n in zip(_probs(session, np.zeros((1, 3, SIZE, SIZE), np.float32)), (len(GRADES), len(CROPS))):
            if out.shape != (1, n) or out.min() < 0 or abs(float(out.sum()) - 1) > 1e-3:
                raise ValueError(f"model output must be {n} probabilities that sum to 1, got {out.round(3).tolist()}")
        side = Path(path + ".data")  # weights stored beside the model by some torch versions: part of the version too
        version = "onnx-" + hashlib.sha256(file.read_bytes() + (side.read_bytes() if side.is_file() else b"")).hexdigest()[:8]
    except Exception:
        log.exception("cannot use the model at %r: grading with the colour rules (heuristic-1)", path)
        return None
    log.info("loaded grading model %s from %s", version, path)
    return Model(session, version)


def predict(model: Model, img: Image.Image) -> tuple[dict, dict]:
    """(grade probabilities, crop probabilities) as plain Python floats, ready for the JSON columns."""
    g, c = _probs(model.session, preprocess(img))
    return ({k: float(v) for k, v in zip(GRADES, g[0])}, {k: float(v) for k, v in zip(CROPS, c[0])})
