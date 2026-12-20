"""Fail-closed hardening: OTP flood limiter, demo-mode env guard, expired-code purge."""
import time
from datetime import timedelta

import pytest
from pydantic import ValidationError

from app import db as app_db
from app import identity
from app.config import Settings
from app.errors import ApiError
from app.models import OtpCode
from tests.test_auth import FARMER, client


def test_flood_refuses_new_numbers_but_keeps_existing_limits():
    now = time.monotonic()
    identity._hits.clear()
    for i in range(10_001):  # a flood of distinct made-up numbers, all recent so eviction cannot help
        identity._hits[f"+88017{i:08d}"] = [now]
    target = "+8801812345678"
    identity._hits[target] = [now]  # this phone requested once, just now
    with pytest.raises(ApiError) as e:
        identity._throttle(target)  # its own 60s limit still applies: history was not wiped
    assert e.value.status == 429
    with pytest.raises(ApiError):
        identity._throttle("+8801999999999")  # a new number under the flood is refused, not admitted
    assert target in identity._hits
    assert "+8801999999999" not in identity._hits


def test_demo_mode_allowed_only_in_development_or_staging():
    for env in ("development", "staging"):
        Settings(_env_file=None, jwt_secret="x" * 32, env=env, otp_demo_mode=True)
    for env in ("production", "prod", "Production", "staging-typo", ""):  # a typo must not leak codes
        with pytest.raises(ValidationError):
            Settings(_env_file=None, jwt_secret="x" * 32, env=env, otp_demo_mode=True)


def test_request_purges_expired_codes_for_the_phone():
    with app_db.SessionLocal() as s:
        s.add(OtpCode(phone=FARMER, code_hash="stale", expires_at=identity._now() - timedelta(minutes=10)))
        s.commit()
    client.post("/api/v1/auth/otp/request", json={"phone": FARMER})
    with app_db.SessionLocal() as s:
        left = s.query(OtpCode).filter(OtpCode.phone == FARMER, OtpCode.expires_at < identity._now()).count()
    assert left == 0