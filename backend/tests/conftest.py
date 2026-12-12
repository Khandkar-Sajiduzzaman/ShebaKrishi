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
