"""Turns the home page photos into light 3D scenes: src/assets/scenes/<n>-<w|p>.webp (picture) and <n>-<w|p>-d.webp (depth, white = near).

Photos: Pexels licence, https://www.pexels.com/photo/<id>/ . Depth: Depth Anything V2 Small (Apache 2.0),
https://huggingface.co/onnx-community/depth-anything-v2-small . Neither is kept in this repository.

    python scripts/make_scenes.py <folder with <id>.jpg> <model.onnx>
"""
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageFilter, ImageOps

# id, mirrored (so the subject stands clear of the text), phone cut: its middle (0 left, 1 right) and how much of the top is left out
# (which lifts the subject above the text), quality
SCENES = [(36848619, False, 0.56, 0.24, 50), (34740056, True, 0.68, 0.26, 62), (33083467, False, 0.44, 0, 62), (40813259, False, 0.45, 0.22, 60), (34964890, False, 0.3, 0, 62)]
CUTS = {"w": (1920, 1200), "p": (810, 1350)}  # wide for computers, tall for phones

photos, model = Path(sys.argv[1]), sys.argv[2]
out = Path(__file__).parent.parent / "src" / "assets" / "scenes"
out.mkdir(parents=True, exist_ok=True)
net = ort.InferenceSession(model, providers=["CPUExecutionProvider"])


def depth(img):
    w, h = (round(s * 700 / max(img.size) / 14) * 14 for s in img.size)
    x = (np.asarray(img.resize((w, h), Image.LANCZOS), np.float32) / 255 - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    d = net.run(None, {net.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0].squeeze()
    lo, hi = np.percentile(d, [0.5, 99.5])
    # Near things grow a little, so that what stretches behind their edge is background and not the thing itself.
    return Image.fromarray((np.clip((d - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))


for n, (pid, mirrored, mid, top, quality) in enumerate(SCENES):
    img = Image.open(photos / f"{pid}.jpg").convert("RGB")
    if mirrored:
        img = ImageOps.mirror(img)
    far = depth(img).resize(img.size, Image.BICUBIC)
    for cut, size in CUTS.items():
        w, h = img.size
        tall = h * (1 - top) if cut == "p" else min(h, w * size[1] / size[0])
        wide = tall * size[0] / size[1]
        left = min(max(w * (mid if cut == "p" else 0.5) - wide / 2, 0), w - wide)
        box = (left, h - tall if cut == "p" else (h - tall) / 2, left + wide, h if cut == "p" else (h + tall) / 2)
        img.resize(size, Image.LANCZOS, box=box).save(out / f"{n}-{cut}.webp", quality=quality, method=6)
        far.resize(tuple(s // 4 for s in size), Image.LANCZOS, box=box).save(out / f"{n}-{cut}-d.webp", quality=80, method=6)
