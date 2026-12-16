"""The fallback grader: plain colour and blemish rules, used while no trained model file is installed.
It is NOT machine learning and the API says so (model_version "heuristic-1").

What it does, per crop: finds the coloured pixels (the fruit), measures how many have the crop's ripe colour and how
many are dark (bruises, rot, spots), turns that into one score q, and maps q to A / B / C.

Limits, read these before trusting a grade:
- It assumes a plain light background and a fruit that fills a good part of the frame. Clutter, hands, crates and
  strong shadows all count as "fruit" or as "dark spots".
- It cannot tell crops apart (it trusts the declared crop) and cannot measure size or firmness.
- Ripe colour is yellow-orange for mango and papaya, red for tomato, red or yellow-green for apple. A green tomato,
  green mango or green papaya scores low (C), even though some buyers want them green.
- Every number below is a guess that works on test pictures. None was fitted on real bazaar photos.
"""
import math

import numpy as np
from PIL import Image

VERSION = "heuristic-1"
RIPE_HUES = {  # degrees on the colour wheel (0 = red, 60 = yellow, 120 = green); a pair (a, b) means a <= hue < b
    "tomato": [(345, 361), (0, 30)],
    "mango": [(25, 75)],
    "papaya": [(20, 55)],
    "apple": [(345, 361), (0, 25), (50, 110)],
}
SAT_MIN, VAL_MIN = 70, 30   # PIL HSV, 0-255. A pixel is "fruit" if it has colour (S) and is not black (V)
DARK_V = 90                 # a fruit pixel darker than this counts as a blemish
FG_MIN = 0.10               # fewer fruit pixels than this share of the photo: the grader cannot judge
A_AT, C_AT, WIDTH = 0.80, 0.50, 0.06  # score q >= A_AT leans A, q <= C_AT leans C; WIDTH sets how soft the edge is
SMOOTH = 0.225              # mixes the answer with "no idea" so the top probability never passes 0.85: a colour rule is never certain


def _sigmoid(x: float) -> float:
    return 1 / (1 + math.exp(-x))


def grade_heuristic(img: Image.Image, crop: str) -> dict:
    """{"probabilities": {"A","B","C"}, "checks": [{"key", "ok"}]} for a (small) RGB image."""
    hsv = np.asarray(img.convert("HSV"))
    hue, sat, val = (hsv[..., i].astype(np.float32) for i in range(3))
    fruit = (sat >= SAT_MIN) & (val >= VAL_MIN)
    if crop not in RIPE_HUES or fruit.mean() < FG_MIN:
        return {"probabilities": {"A": 1 / 3, "B": 1 / 3, "C": 1 / 3}, "checks": []}  # "I cannot tell": the caller asks for review
    deg = hue[fruit] * 360 / 255
    ripe = np.zeros(deg.shape, bool)
    for lo, hi in RIPE_HUES[crop]:
        ripe |= (deg >= lo) & (deg < hi)
    colour, blemish = float(ripe.mean()), float((val[fruit] < DARK_V).mean())
    q = min(1.0, max(0.0, colour - 3 * blemish))
    pa, pc = _sigmoid((q - A_AT) / WIDTH), _sigmoid((C_AT - q) / WIDTH)
    p = {"A": pa, "B": max(0.0, 1 - pa - pc), "C": pc}
    total = sum(p.values())
    p = {k: (1 - SMOOTH) * v / total + SMOOTH / 3 for k, v in p.items()}
    return {"probabilities": {k: round(float(v), 4) for k, v in p.items()},
            "checks": [{"key": "grade.colour", "ok": colour >= 0.6}, {"key": "grade.bruise", "ok": blemish <= 0.08}]}
