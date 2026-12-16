import os

# shortcut: SQLite for quick tests; pooling, payout and concurrency tests need real Postgres (test-plan.md).
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["OTP_DEMO_MODE"] = "true"
os.environ["JWT_SECRET"] = "test-secret-" + "x" * 32

import pytest  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app import db as app_db  # noqa: E402
from app.models import Base  # noqa: E402
from app.seed import seed  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_limiter():
    from app import identity
    identity._hits.clear()


@pytest.fixture(autouse=True)
def stub_grader(request, monkeypatch):
    """Most tests upload a fake JPEG (JPEG in test_lots.py) and only need "a lot got graded B". The real grade() decodes
    the image, so pin the old fixed answer. Tests of the real grader opt out with @pytest.mark.real_grader."""
    if request.node.get_closest_marker("real_grader"):
        return
    from app.lots import grading
    monkeypatch.setattr(grading, "grade", lambda photo, crop: {
        "kind": "graded", "grade": "B", "confidence": 0.75, "probabilities": {"A": 0.15, "B": 0.75, "C": 0.10},
        "crop_check": {"declared": crop, "predicted": crop, "confidence": 1.0},
        "photo_quality": {"blur": None, "brightness": None}, "checks": [], "model_version": "stub-0"})


@pytest.fixture(autouse=True)
def no_model(monkeypatch):
    """A GRADER_MODEL_PATH on your own machine must not change test results. Tests that want a model set their own."""
    from app.config import settings
    from app.lots import onnx_model
    monkeypatch.setattr(settings, "grader_model_path", "")
    onnx_model.load.cache_clear()
    yield
    onnx_model.load.cache_clear()


@pytest.fixture(autouse=True)
def database():
    """Fresh in-memory schema per test, rebinding the app's engine so one connection is shared."""
    from sqlalchemy import create_engine
    eng = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    Base.metadata.create_all(eng)
    app_db.engine = eng
    app_db.SessionLocal.configure(bind=eng)
    import app.main as main
    main.engine = eng
    with app_db.SessionLocal() as s:
        seed(s)
    yield
    Base.metadata.drop_all(eng)
