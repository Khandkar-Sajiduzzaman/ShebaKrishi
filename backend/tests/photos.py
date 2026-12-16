"""Make test photos in code, so no real photo is ever committed. A "fruit" is a coloured ellipse with fine
texture on a plain light background: the kind of picture the grader is meant for."""
import io

import numpy as np
from PIL import Image, ImageFilter

RED, YELLOW, GREEN = (200, 30, 30), (235, 190, 40), (110, 160, 50)


def fruit_jpeg(color=RED, size=400, spots=0.0, blur=0.0, light=1.0, seed=0) -> bytes:
    """color: fruit RGB. spots: share of the fruit covered by dark blemishes. blur: Gaussian radius.
    light: multiplier on all pixels (0.2 = dark photo)."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[:size, :size]
    fruit = ((x - size / 2) / (0.38 * size)) ** 2 + ((y - size / 2) / (0.34 * size)) ** 2 <= 1
    a = np.full((size, size, 3), (235, 235, 230), dtype=np.float32)
    a[fruit] = color
    a += rng.normal(0, 8, a.shape)  # skin texture; also what the blur measure feeds on
    dark, r = np.zeros(fruit.shape, bool), size // 25  # blemishes are round dark patches, placed until they cover `spots`
    while spots and (dark & fruit).sum() < spots * fruit.sum():
        cx, cy = rng.integers(size // 4, 3 * size // 4, 2)
        dark |= (x - cx) ** 2 + (y - cy) ** 2 <= r * r
    a[dark & fruit] = (50, 30, 20)
    img = Image.fromarray(np.clip(a * light, 0, 255).astype(np.uint8))
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=92)
    return buf.getvalue()
