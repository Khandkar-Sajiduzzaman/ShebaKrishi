"""The ONNX seam, tested with a tiny dummy model built here (no real weights exist yet). Needs the `onnx` package,
which lives in ml/requirements.txt only: without it these tests are skipped, not failed."""
import json

import numpy as np
import pytest
from PIL import Image

onnx = pytest.importorskip("onnx")
from onnx import TensorProto as T, helper as h, numpy_helper as nh  # noqa: E402

from app.config import settings  # noqa: E402
from app.lots import grading, onnx_model  # noqa: E402
from tests.photos import RED, fruit_jpeg  # noqa: E402
from tests.test_lots import AGENT1, client, hdr, local_store, post_lot  # noqa: E402, F401

pytestmark = pytest.mark.real_grader


def write_model(path, grade_logits, crop_logits, softmax=True):
    """image -> average colour (1,3) -> x0 @ zeros + fixed logits -> (softmax) -> grade_probs, crop_probs.
    Same input and output names and shapes as the file ml/grading/export_onnx.py writes."""
    nodes = [h.make_node("GlobalAveragePool", ["image"], ["pool"]), h.make_node("Flatten", ["pool"], ["flat"])]
    inits = []
    for name, logits in (("grade", grade_logits), ("crop", crop_logits)):
        n = len(logits)
        inits += [nh.from_array(np.zeros((3, n), np.float32), f"{name}_w"), nh.from_array(np.array(logits, np.float32), f"{name}_b")]
        nodes += [h.make_node("MatMul", ["flat", f"{name}_w"], [f"{name}_z"]), h.make_node("Add", [f"{name}_z", f"{name}_b"], [f"{name}_s"])]
        nodes.append(h.make_node("Softmax" if softmax else "Identity", [f"{name}_s"], [f"{name}_probs"]))
    graph = h.make_graph(nodes, "tiny", [h.make_tensor_value_info("image", T.FLOAT, [1, 3, 224, 224])],
                         [h.make_tensor_value_info("grade_probs", T.FLOAT, [1, len(grade_logits)]),
                          h.make_tensor_value_info("crop_probs", T.FLOAT, [1, len(crop_logits)])], inits)
    m = h.make_model(graph, opset_imports=[h.make_opsetid("", 13)])
    m.ir_version = 8
    onnx.save(m, path)


@pytest.fixture
def use_model(tmp_path, monkeypatch):
    def use(grade_logits, crop_logits, softmax=True):
        write_model(tmp_path / "m.onnx", grade_logits, crop_logits, softmax)
        monkeypatch.setattr(settings, "grader_model_path", str(tmp_path / "m.onnx"))
        onnx_model.load.cache_clear()
    return use


TOMATO_A = ([4, 0, 0], [4, 0, 0, 0, 0])  # model says: grade A (0.96), crop tomato (0.93)


def test_confident_model_answer_is_graded_with_model_version(use_model):
    use_model(*TOMATO_A)
    r = grading.grade(fruit_jpeg(RED), "tomato")
    assert (r["kind"], r["grade"]) == ("graded", "A")
    assert r["model_version"].startswith("onnx-") and len(r["model_version"]) == 13
    assert r["crop_check"]["declared"] == r["crop_check"]["predicted"] == "tomato"
    assert abs(sum(r["probabilities"].values()) - 1) < 1e-5 and r["confidence"] == r["probabilities"]["A"] > 0.9
    json.dumps(r)  # plain Python floats, not numpy float32: the router stores this in JSON columns


def test_low_confidence_goes_to_review_with_a_suggestion(use_model):
    use_model([0.3, 0.2, 0], [4, 0, 0, 0, 0])
    r = grading.grade(fruit_jpeg(RED), "tomato")
    assert (r["kind"], r["reason"], r["suggestion"], r["grade"]) == ("needs_review", "low_confidence", "A", None)


def test_wrong_crop_goes_to_review_even_when_grade_is_confident(use_model):
    use_model(*TOMATO_A)
    r = grading.grade(fruit_jpeg(RED), "mango")
    assert (r["kind"], r["reason"], r["suggestion"]) == ("needs_review", "crop_mismatch", "A")
    assert r["crop_check"]["predicted"] == "tomato"


def test_model_saying_other_is_a_crop_mismatch(use_model):
    use_model([4, 0, 0], [0, 0, 0, 0, 4])
    assert grading.grade(fruit_jpeg(RED), "tomato")["reason"] == "crop_mismatch"


@pytest.mark.parametrize("what", ["unset", "missing file", "raw scores not probabilities"])
def test_no_usable_model_falls_back_to_heuristic(what, use_model, monkeypatch, tmp_path):
    if what == "missing file":
        monkeypatch.setattr(settings, "grader_model_path", str(tmp_path / "nope.onnx"))
    elif what != "unset":
        use_model([4, 0, 0], [4, 0, 0, 0, 0], softmax=False)  # logits 4,0,0 sum to 4: refused at load
    onnx_model.load.cache_clear()
    assert onnx_model.load() is None
    assert grading.grade(fruit_jpeg(RED), "tomato")["model_version"] == "heuristic-1"


def test_preprocess_matches_training_numbers():
    x = onnx_model.preprocess(Image.new("RGB", (640, 480), (255, 0, 128)))
    assert x.shape == (1, 3, 224, 224) and x.dtype == np.float32
    want = (np.array([1.0, 0.0, 128 / 255]) - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    assert np.allclose(x[0, :, 0, 0], want, atol=1e-5)


def test_api_with_model_stores_onnx_version(use_model):
    use_model(*TOMATO_A)
    h = hdr(AGENT1)
    assert post_lot(h, photo=fruit_jpeg(RED)).json()["state"] == "graded"
    gr = client.get("/api/v1/lots/L-1001", headers=h).json()["gradeResult"]
    assert gr["modelVersion"].startswith("onnx-") and gr["cropCheck"]["predicted"] == "tomato" and gr["decidedBy"] == "model"
