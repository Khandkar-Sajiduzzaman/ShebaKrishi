"""Turn the trained weights (out/grader.pt, saved by train.py) into the ONNX file the backend loads.

    python -m ml.grading.export_onnx --weights out/grader.pt --out out/grader.onnx

train.py already exports an ONNX file at the end of a run. Use this script to re-export later (a new opset, a new
temperature) without training again. It reuses train.Export, so the file has exactly the contract the backend expects
(backend/app/lots/onnx_model.py):
  input  "image"       float32 (1, 3, 224, 224)
  output "grade_probs" (1, 3) probabilities A, B, C   (softmax and the temperature from meta.json are inside the file)
  output "crop_probs"  (1, 5) probabilities tomato, mango, papaya, apple, other

PREPROCESSING IS NOT IN THE FILE. The backend does it before calling the model: resize to 224x224 (bilinear), scale to
0-1, subtract MEAN, divide by STD (the ImageNet numbers in train.py). That must match training (Photos in train.py).
If you change the size, the normalisation or the colour order in training, change preprocess() in onnx_model.py too.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch

from ml.grading.train import CROPS, GRADES, Export, Grader


def main(weights: str, out: str) -> None:
    w = Path(weights)
    temp = json.loads(w.with_name("meta.json").read_text())["temperature"]  # written by train.py next to grader.pt
    model = Grader()
    model.load_state_dict(torch.load(w, map_location="cpu"))
    wrapper, dummy = Export(model.eval(), temp).eval(), torch.randn(1, 3, 224, 224)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(wrapper, dummy, out, input_names=["image"], output_names=["grade_probs", "crop_probs"], opset_version=17)
    # newer torch stores the weights in a side file (grader.onnx.data); fold them back into one self-contained file
    onnx.save(onnx.load(out), out, save_as_external_data=False)
    Path(out + ".data").unlink(missing_ok=True)
    got = ort.InferenceSession(out, providers=["CPUExecutionProvider"]).run(None, {"image": dummy.numpy()})
    want = [t.detach().numpy() for t in wrapper(dummy)]
    ok = all(np.allclose(g, t, atol=1e-4) for g, t in zip(got, want))
    print(f"wrote {out}: grade_probs {got[0].shape} {GRADES}, crop_probs {got[1].shape} {CROPS}, temperature {temp:.3f}")
    print("onnx matches torch:", ok)
    if not ok:
        raise SystemExit("export check failed")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--weights", required=True)
    ap.add_argument("--out", default="out/grader.onnx")
    a = ap.parse_args()
    main(a.weights, a.out)
