"""The startup download of the grader: a file is accepted only when its SHA-256 matches."""
import hashlib
import io
import urllib.request
from pathlib import Path

from scripts.fetch_grader import fetch

GOOD = b"pretend onnx bytes"
GOOD_SHA = hashlib.sha256(GOOD).hexdigest()


class _Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def _serve(monkeypatch, data):
    monkeypatch.setattr(urllib.request, "urlopen", lambda url, timeout=0: _Resp(data))


def test_no_url_and_no_file_is_skipped(tmp_path):
    assert fetch("", tmp_path / "grader.onnx", GOOD_SHA) == "skipped"


def test_matching_download_is_saved(tmp_path, monkeypatch):
    _serve(monkeypatch, GOOD)
    target = tmp_path / "models" / "grader.onnx"
    assert fetch("https://example.invalid/grader.onnx", target, GOOD_SHA) == "downloaded"
    assert target.read_bytes() == GOOD


def test_wrong_hash_is_refused_and_leaves_no_file(tmp_path, monkeypatch):
    _serve(monkeypatch, b"tampered")
    target = tmp_path / "grader.onnx"
    assert fetch("https://example.invalid/x", target, GOOD_SHA) == "failed"
    assert not target.exists()
    assert not list(tmp_path.glob("*.part"))


def test_existing_good_file_is_not_downloaded_again(tmp_path, monkeypatch):
    target = tmp_path / "grader.onnx"
    target.write_bytes(GOOD)
    monkeypatch.setattr(urllib.request, "urlopen", lambda *a, **k: (_ for _ in ()).throw(AssertionError("no")))
    assert fetch("https://example.invalid/x", target, GOOD_SHA) == "present"


def test_network_error_is_reported_not_raised(tmp_path, monkeypatch):
    def boom(*a, **k):
        raise OSError("no route")
    monkeypatch.setattr(urllib.request, "urlopen", boom)
    assert fetch("https://example.invalid/x", tmp_path / "grader.onnx", GOOD_SHA) == "failed"
