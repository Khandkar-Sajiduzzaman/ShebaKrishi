"""Photo-quality gate (architecture.md section 11). Runs before the model: a blurry or dark photo
must never get a grade. Thresholds are starting points, tune them on real hub photos."""
import numpy as np
from PIL import Image

BLUR_MIN = 100.0              # Laplacian variance below this = too blurry (tune on real photos)
BRIGHT_MIN, BRIGHT_MAX = 40, 220


def gray(img: Image.Image) -> np.ndarray:
    return np.asarray(img.convert("L"), dtype=np.float64)


def laplacian_variance(g: np.ndarray) -> float:
    """Variance of the 4-neighbour Laplacian. Sharp edges give a high value, blur gives a low one."""
    lap = -4 * g[1:-1, 1:-1] + g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:]
    return float(lap.var())


def photo_issue(img: Image.Image) -> str | None:
    """None if the photo is fine, else the API's photoIssue code."""
    g = gray(img)
    if laplacian_variance(g) < BLUR_MIN:
        return "photo_too_blurry"
    if not BRIGHT_MIN <= g.mean() <= BRIGHT_MAX:
        return "photo_too_dark_or_bright"
    return None
