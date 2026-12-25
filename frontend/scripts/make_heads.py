"""Cuts the home page photos into the small headers of the inner screens: src/assets/heads/<name>-<w|p>.webp.

Photos: Pexels licence, https://www.pexels.com/photo/<id>/ (not kept in this repository).

    python scripts/make_heads.py <folder with <id>.jpg>
"""
import sys
from pathlib import Path

from PIL import Image, ImageOps

# name: id, mirrored, then per cut the middle of the subject (x, y) and the share of the photo's width that is kept
HEADS = {
    "farmer": (36848619, False, (0.5, 0.5, 1), (0.56, 0.52, 0.55)),
    "login": (34740056, True, (0.5, 0.52, 1), (0.6, 0.55, 0.6)),
    "buyer": (33083467, False, (0.5, 0.5, 1), (0.42, 0.5, 0.7)),
    "admin": (40813259, False, (0.5, 0.55, 1), (0.45, 0.55, 0.8)),
    "hub": (34964890, False, (0.5, 0.35, 1), (0.4, 0.35, 0.8)),
}
CUTS = {"w": (1600, 520), "p": (800, 480)}  # wide for computers, phone

out = Path(__file__).parent.parent / "src" / "assets" / "heads"
out.mkdir(parents=True, exist_ok=True)
for name, (pid, mirrored, *cuts) in HEADS.items():
    img = Image.open(Path(sys.argv[1]) / f"{pid}.jpg").convert("RGB")
    if mirrored:
        img = ImageOps.mirror(img)
    for (cut, size), (x, y, keep) in zip(CUTS.items(), cuts):
        wide = img.width * keep
        tall = wide * size[1] / size[0]
        left = min(max(img.width * x - wide / 2, 0), img.width - wide)
        top = min(max(img.height * y - tall / 2, 0), img.height - tall)
        img.resize(size, Image.LANCZOS, box=(left, top, left + wide, top + tall)).save(out / f"{name}-{cut}.webp", quality=52, method=6)
