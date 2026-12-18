"""Exact final-feature Grad-CAM for the pinned V1 ONNX, targeting raw grade logits.

V1's final activation F goes directly into global average pooling and a linear
grade head z_c = b_c + sum_k W_ck mean(F_k). The spatially averaged derivative
of z_c with respect to F_k is W_ck/(H*W); the positive scaling disappears when
normalizing the heatmap. This is Grad-CAM without a separate autograd model.
"""
import base64
import io
from functools import lru_cache

import numpy as np
from PIL import Image

from . import grading, quality


@lru_cache(maxsize=1)
def _explanation_session(path):
    import onnx
    import onnxruntime as ort

    model = onnx.load_model_from_string(grading.model_bytes(path))
    activation = "/model/features/features.12/features.12.2/HardSwish_output_0"
    weights = next(w for w in model.graph.initializer if w.name == "model.grade.weight")
    weights = onnx.numpy_helper.to_array(weights)
    if weights.shape != (3, 576):
        raise ValueError("Unexpected V1 grade weights")
    model.graph.output.append(onnx.helper.make_tensor_value_info(
        activation, onnx.TensorProto.FLOAT, [1, 576, 7, 7]))
    session = ort.InferenceSession(model.SerializeToString(), providers=["CPUExecutionProvider"])
    return session, activation, weights


def _overlay(img, features, weights):
    cam = np.maximum(np.einsum("c,chw->hw", weights, features), 0)
    if not np.isfinite(cam).all():
        raise ValueError("Nonfinite activation")
    peak = float(cam.max())
    has_signal = peak > 1e-10 and float(np.ptp(cam)) > 1e-10
    if not has_signal:
        return None, False
    signal = np.asarray(Image.fromarray((cam / peak * 255).astype(np.uint8))
                        .resize(img.size, Image.Resampling.BILINEAR), dtype=np.float32) / 255
    # Red intensity represents positive class evidence. Zero evidence leaves the image alone.
    alpha = .75 * signal[..., None]
    rgb = np.asarray(img, dtype=np.float32)
    red = np.array([255, 32, 16], dtype=np.float32)
    overlay = Image.fromarray(np.clip(rgb * (1 - alpha) + red * alpha, 0, 255).astype(np.uint8))
    buf = io.BytesIO()
    overlay.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii"), True


def generate(photo_bytes, probabilities):
    gp = grading._probabilities([probabilities[g] for g in grading.GRADES], 3)
    img, x = grading.prepare_input(quality.load(photo_bytes))
    session, activation, weights = _explanation_session(grading.model_path())
    probs, features = session.run(["grade_probs", activation], {"image": x})
    if features.shape != (1, 576, 7, 7) or not np.allclose(probs[0], gp, atol=1e-4, rtol=1e-4):
        raise ValueError("Explanation does not match the stored V1 prediction")
    maps = []
    for idx in np.argsort(-gp, kind="stable")[:2]:
        png, signal = _overlay(img, features[0], weights[idx])
        maps.append({"grade": grading.GRADES[idx], "probability": float(gp[idx]),
                     "pngBase64": png, "hasSignal": signal})
    return {"modelVersion": grading.MODEL_VERSION, "method": "Grad-CAM",
            "target": "raw_grade_logit", "featureResolution": [7, 7], "heatmaps": maps}
