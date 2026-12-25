"""Cuts the four crops out of studio photos for src/assets/crops/: bright even light, whole fruit, clear background.

Photos: Unsplash licence, https://unsplash.com/photos/<page> (not kept in this repository).
tomato ksVCLx3jJ5Y Gabriel Mihalcea, mango 7iLlgS5o09c Becky Mattson, apple rxN2MRdFJVg Amit Lahav,
papaya ICIjDKVIOd0 Antonio Castellano (whole) and XEhf32GjdnU Isaac N.C. (cut).

    python scripts/make_crop_photos.py <folder with <page>.jpg> <isnet-general-use.onnx>

The model is the one rembg uses: https://github.com/danielgatis/rembg/releases/tag/v0.0.0
"""
import sys
from pathlib import Path

import numpy as np
import onnxruntime
from PIL import Image, ImageFilter

SIZE = 480  # largest use is 240 CSS px on a 2x screen
src = Path(sys.argv[1])
model = onnxruntime.InferenceSession(sys.argv[2])
out = Path(__file__).parent.parent / "src/assets/crops"
out.mkdir(parents=True, exist_ok=True)


def cut(page):
    """The fruit alone, its edge found by the IS-Net background removal model."""
    im = Image.open(src / f"{page}.jpg").convert("RGB")
    x = np.asarray(im.resize((1024, 1024), Image.LANCZOS), dtype=np.float32) / 255 - 0.5
    a = model.run(None, {model.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})[0][0, 0]
    a = np.clip(((a - a.min()) / (a.max() - a.min()) - 0.15) / 0.7, 0, 1)  # no grey haze, no thin holes
    alpha = Image.fromarray((a * 255).astype("uint8")).resize(im.size, Image.LANCZOS).filter(ImageFilter.MinFilter(3))
    im.putalpha(alpha)
    return im.crop(alpha.point(lambda v: 255 * (v > 40)).getbbox())


def papaya():
    whole = cut("ICIjDKVIOd0")
    half = cut("XEhf32GjdnU").rotate(-58, Image.BICUBIC, expand=True)
    half = half.crop(half.getbbox())
    half = half.resize((round(whole.width * 1.25), round(whole.width * 1.25 * half.height / half.width)), Image.LANCZOS)
    im = Image.new("RGBA", (round(whole.width * 1.75), round(whole.height * 1.3)))
    im.alpha_composite(whole)
    im.alpha_composite(half, (im.width - half.width, im.height - half.height))
    return im.crop(im.getbbox())


crops = {
    "tomato": lambda: cut("ksVCLx3jJ5Y"),
    "mango": lambda: cut("7iLlgS5o09c"),
    "papaya": papaya,
    "apple": lambda: cut("rxN2MRdFJVg"),
}
for crop, make in crops.items():
    im = make()
    im.thumbnail((SIZE, SIZE), Image.LANCZOS)
    im.save(out / f"{crop}.webp", quality=80, method=6)
    print(crop, im.size, (out / f"{crop}.webp").stat().st_size)
