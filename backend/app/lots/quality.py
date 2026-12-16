"""Photo-quality gate (architecture.md section 11). Runs before any grader: a blurry, dark or bright photo
must never get a grade. Decoding lives here too, so every later grader gets the same safe image.

Calibrate the three numbers below from your own photos:  python -m app.lots.quality path/to/photos
It prints blur and brightness per file. Take 10 sharp and 10 blurry photos in the real hub light, then set
BLUR_MIN between the two groups and BRIGHT_MIN / BRIGHT_MAX just outside your normal range.
"""
import io
import sys
from pathlib import Path

import numpy as np
from PIL import Image

MAX_PIXELS = 40_000_000       # refuse "decompression bombs": a small file that expands to a huge image
WORK_SIDE = 512               # measure on a fixed size so the blur number does not depend on the camera
BLUR_MIN = 100.0              # Laplacian variance below this = too blurry. STARTING VALUE, not calibrated on hub photos
BRIGHT_MIN, BRIGHT_MAX = 40, 220  # mean grey level (0-255) outside this = too dark / too bright. Also a starting value


def load(photo_bytes: bytes) -> Image.Image:
    """Decode an uploaded JPEG to RGB. Raises ValueError (or a Pillow error) for anything that is not a normal JPEG."""
    im = Image.open(io.BytesIO(photo_bytes))
    if im.format != "JPEG":
        raise ValueError("not a JPEG")
    if im.width * im.height > MAX_PIXELS:
        raise ValueError("image too large")
    im.draft("RGB", (2 * WORK_SIDE, 2 * WORK_SIDE))  # lets the JPEG decoder shrink big photos while it reads them
    return im.convert("RGB")


def small(img: Image.Image) -> Image.Image:
    """A copy no bigger than WORK_SIDE on its longest side."""
    s = img.copy()
    s.thumbnail((WORK_SIDE, WORK_SIDE))
    return s


def measure(img: Image.Image) -> dict:
    """{"blur": Laplacian variance, "brightness": mean grey 0-255} of the WORK_SIDE version of img."""
    g = np.asarray(small(img).convert("L"), dtype=np.float32)
    lap = -4 * g[1:-1, 1:-1] + g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:]
    return {"blur": float(lap.var()), "brightness": float(g.mean())}


def issue(q: dict) -> str | None:
    """None if the photo is fine, else the API's photoIssue code. Brightness first: a dark photo is also low-variance,
    and "too dark" is the right retake advice."""
    if not BRIGHT_MIN <= q["brightness"] <= BRIGHT_MAX:
        return "photo_too_dark_or_bright"
    if q["blur"] < BLUR_MIN:
        return "photo_too_blurry"
    return None


def main(paths: list[str]) -> None:
    files = [f for p in paths for f in (sorted(Path(p).glob("*.jp*g")) if Path(p).is_dir() else [Path(p)])]
    for f in files:
        q = measure(load(f.read_bytes()))
        print(f"{f.name}\tblur={q['blur']:.1f}\tbrightness={q['brightness']:.1f}\t{issue(q) or 'ok'}")


if __name__ == "__main__":
    main(sys.argv[1:])
