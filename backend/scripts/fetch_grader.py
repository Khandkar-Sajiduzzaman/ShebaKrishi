"""Download the V1 grader (grader.onnx) at container start, and refuse any file whose SHA-256 is wrong.

The model is not in git (see .gitignore: *.onnx). Set GRADER_MODEL_URL on the host to a link to the file.
If the URL is unset, or the download fails, the API still starts: lots then go to manual review
(reason model_unavailable). It never invents a grade.
"""
import hashlib
import os
import sys
import tempfile
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # so `app` imports from the backend root

from app.lots import grading  # noqa: E402


def fetch(url: str, target: Path, expected_sha256: str = grading.MODEL_SHA256, timeout: int = 120) -> str:
    """Return "present", "downloaded", "skipped" (no URL) or "failed". Never leaves a bad file behind."""
    if target.is_file() and hashlib.sha256(target.read_bytes()).hexdigest() == expected_sha256:
        return "present"
    if not url:
        return "skipped"
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=target.parent, suffix=".part")
    try:
        with os.fdopen(fd, "wb") as out, urllib.request.urlopen(url, timeout=timeout) as src:
            while chunk := src.read(1 << 20):
                out.write(chunk)
        if hashlib.sha256(Path(tmp).read_bytes()).hexdigest() != expected_sha256:
            os.unlink(tmp)
            return "failed"
        os.replace(tmp, target)
        return "downloaded"
    except Exception:
        if os.path.exists(tmp):
            os.unlink(tmp)
        return "failed"


if __name__ == "__main__":
    status = fetch(os.environ.get("GRADER_MODEL_URL", ""), Path(grading.model_path()))
    print(f"grader model: {status}", flush=True)
    if status == "failed":
        print("grader model not loaded: lots will go to manual review", flush=True)
    sys.exit(0)  # never block the API from starting
