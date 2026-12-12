"""Phone + 6-digit OTP login (architecture.md section 7). No SMS gateway: demo mode shows the code."""
import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .deps import get_db
from .errors import ApiError
from .models import HubAgent, OtpCode, User

router = APIRouter(prefix="/api/v1/auth/otp", tags=["auth"])
log = logging.getLogger("identity")
OTP_TTL, RESEND_SEC, MAX_TRIES = timedelta(minutes=5), 60, 5


class PhoneIn(BaseModel):
    phone: str = Field(pattern=r"^\+8801\d{9}$")  # Bangladesh mobile, E.164


class VerifyIn(PhoneIn):
    code: str = Field(pattern=r"^\d{6}$")


def _hash(phone: str, code: str) -> str:
    return hashlib.sha256(f"{settings.jwt_secret}:{phone}:{code}".encode()).hexdigest()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(d: datetime) -> datetime:  # SQLite returns naive datetimes
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


@router.post("/request")
def request_otp(body: PhoneIn, db: Session = Depends(get_db)):
    last = db.scalar(select(OtpCode).where(OtpCode.phone == body.phone).order_by(OtpCode.id.desc()))
    if last and (_now() - _aware(last.created_at)).total_seconds() < RESEND_SEC:
        raise ApiError(429, "otp_rate_limited", details={"retryAfterSec": RESEND_SEC})
    out = {"sent": True, "retryAfterSec": RESEND_SEC}
    user = db.scalar(select(User).where(User.phone == body.phone, User.active))
    if not user:  # same answer for unknown phones: no account probing
        return out
    code = f"{secrets.randbelow(10**6):06d}"
    db.add(OtpCode(phone=body.phone, code_hash=_hash(body.phone, code), expires_at=_now() + OTP_TTL))
    db.commit()
    if settings.otp_demo_mode:
        log.warning("DEMO OTP for %s: %s", body.phone, code)
        out["demoCode"] = code
    return out


@router.post("/verify")
def verify_otp(body: VerifyIn, db: Session = Depends(get_db)):
    otp = db.scalar(select(OtpCode).where(OtpCode.phone == body.phone).order_by(OtpCode.id.desc()))
    if not otp or _aware(otp.expires_at) < _now() or otp.attempts >= MAX_TRIES:
        raise ApiError(400, "invalid_code")
    otp.attempts += 1
    if not hmac.compare_digest(otp.code_hash, _hash(body.phone, body.code)):
        db.commit()
        raise ApiError(400, "invalid_code")
    otp.attempts = MAX_TRIES  # one use only
    user = db.scalar(select(User).where(User.phone == body.phone, User.active))
    hub = db.get(HubAgent, user.id) if user.role == "hub_agent" else None
    exp = _now() + timedelta(hours=24 if user.role == "hub_agent" else 12)  # a day offline must not log agents out
    token = jwt.encode({"sub": str(user.id), "role": user.role, "hub_id": hub.hub_id if hub else None,
                        "exp": exp}, settings.jwt_secret, algorithm="HS256")
    db.commit()
    return {"token": token, "expiresAt": exp.isoformat(),
            "user": {"id": f"U-{user.id}", "role": user.role, "lang": user.lang,
                     "hubId": hub.hub_id if hub else None}}
