"""Phone + 6-digit OTP login (architecture.md section 7). No SMS gateway: demo mode shows the code."""
import hmac
import logging
import secrets
import time
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .audit import audit
from .config import settings
from .deps import get_db
from .errors import ApiError
from .models import Buyer, HubAgent, OtpCode, User

router = APIRouter(prefix="/api/v1/auth/otp", tags=["auth"])
log = logging.getLogger("identity")
OTP_TTL, RESEND_SEC, MAX_TRIES, MAX_PER_HOUR = timedelta(minutes=5), 60, 5, 10


NEW_PHONE = r"^\+8801[3-9]\d{8}$"  # Bangladesh mobile operators start 013 to 019


class PhoneIn(BaseModel):
    phone: str = Field(pattern=r"^\+8801\d{9}$")  # Bangladesh mobile, E.164


class RequestIn(PhoneIn):
    signup: bool = False  # a new buyer proves the number is theirs before the account exists


class VerifyIn(PhoneIn):
    code: str = Field(pattern=r"^\d{6}$")


class BuyerIn(VerifyIn):
    model_config = ConfigDict(str_strip_whitespace=True)
    phone: str = Field(pattern=NEW_PHONE)
    business: str = Field(min_length=2, max_length=120)
    address: str = Field(min_length=5, max_length=200)
    lat: float = Field(ge=20.5, le=26.7)  # inside Bangladesh: the delivery route is planned to this point
    lng: float = Field(ge=88.0, le=92.7)


def _hash(phone: str, code: str) -> str:
    # keyed HMAC with an "otp" label so the JWT signing key is not reused as a bare hash salt
    return hmac.new(settings.jwt_secret.encode(), f"otp:{phone}:{code}".encode(), "sha256").hexdigest()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(d: datetime) -> datetime:  # SQLite returns naive datetimes
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


# shortcut: in-process limiter, per phone, same answer for known and unknown phones (no probing);
# not shared across instances or restarts. Upgrade to a DB/Redis counter if Render runs >1 instance.
_hits: dict[str, list[float]] = {}


def _throttle(phone: str) -> None:
    now = time.monotonic()
    if len(_hits) > 10_000:  # bound memory against floods of made-up numbers
        for k in [k for k, v in _hits.items() if now - v[-1] > 3600]:
            del _hits[k]
        if len(_hits) > 10_000 and phone not in _hits:  # still flooded: refuse new numbers, never wipe existing limits
            raise ApiError(429, "otp_rate_limited", details={"retryAfterSec": RESEND_SEC})
    hits = [t for t in _hits.get(phone, []) if now - t < 3600]
    if (hits and now - hits[-1] < RESEND_SEC) or len(hits) >= MAX_PER_HOUR:
        raise ApiError(429, "otp_rate_limited", details={"retryAfterSec": RESEND_SEC})
    _hits[phone] = hits + [now]


@router.post("/request")
def request_otp(body: RequestIn, db: Session = Depends(get_db)):
    _throttle(body.phone)
    out = {"sent": True, "retryAfterSec": RESEND_SEC}
    user = db.scalar(select(User).where(User.phone == body.phone, User.active))
    if not user and not body.signup:  # same answer for unknown phones: no account probing
        return out
    # purge every expired row: signup lets strangers' numbers in, so nobody may ever come back to clear theirs
    db.execute(delete(OtpCode).where(OtpCode.expires_at < _now()))
    code = f"{secrets.randbelow(10**6):06d}"
    db.add(OtpCode(phone=body.phone, code_hash=_hash(body.phone, code), expires_at=_now() + OTP_TTL))
    db.commit()
    if settings.otp_demo_mode:
        log.warning("DEMO OTP for %s: %s", body.phone, code)
        out["demoCode"] = code
    return out


def _use_code(db: Session, body: VerifyIn) -> None:
    """Spend the code or raise. The caller commits."""
    # One atomic statement claims a try on every live code, so parallel guesses cannot all read attempts=0,
    # and a stranger requesting a new code does not invalidate the user's earlier one.
    live = db.execute(update(OtpCode).where(OtpCode.phone == body.phone, OtpCode.expires_at > _now(),
                                            OtpCode.attempts < MAX_TRIES)
                      .values(attempts=OtpCode.attempts + 1).returning(OtpCode.code_hash),
                      execution_options={"synchronize_session": False}).scalars().all()
    db.commit()
    guess = _hash(body.phone, body.code)
    if not any([hmac.compare_digest(h, guess) for h in live]):
        raise ApiError(400, "invalid_code")
    db.execute(update(OtpCode).where(OtpCode.phone == body.phone).values(attempts=MAX_TRIES),  # one use only
               execution_options={"synchronize_session": False})


def _session(db: Session, user: User) -> dict:
    hub = db.get(HubAgent, user.id) if user.role == "hub_agent" else None
    exp = _now() + timedelta(hours=24 if user.role == "hub_agent" else 12)  # a day offline must not log agents out
    token = jwt.encode({"sub": str(user.id), "role": user.role, "hub_id": hub.hub_id if hub else None,
                        "exp": exp}, settings.jwt_secret, algorithm="HS256")
    return {"token": token, "expiresAt": exp.isoformat(),
            "user": {"id": f"U-{user.id}", "role": user.role, "lang": user.lang,
                     "hubId": hub.hub_id if hub else None}}


@router.post("/verify")
def verify_otp(body: VerifyIn, db: Session = Depends(get_db)):
    _use_code(db, body)
    user = db.scalar(select(User).where(User.phone == body.phone, User.active))
    if not user:  # deactivated between request and verify
        db.commit()
        raise ApiError(400, "invalid_code")
    db.commit()
    return _session(db, user)


@router.post("/register-buyer", status_code=201)
def register_buyer(body: BuyerIn, db: Session = Depends(get_db)):
    """Buyers register themselves. The role is fixed here: farmers are added by a hub agent, hub agents by an admin."""
    _use_code(db, body)
    db.commit()  # the code stays spent even if the account cannot be made
    for _ in range(5):
        if db.scalar(select(User.id).where(User.phone == body.phone)):
            raise ApiError(409, "phone_taken")  # only the owner of the number gets this far
        try:
            user = User(phone=body.phone, role="buyer")
            db.add(user)
            db.flush()
            # numeric max, not count: ids need not be contiguous
            last = max((int(i[2:]) for i in db.scalars(select(Buyer.id))), default=0)
            buyer = Buyer(id=f"B-{last + 1}", user_id=user.id, business_name=body.business, address=body.address,
                          lat=body.lat, lng=body.lng)
            db.add(buyer)
            audit(db, user, "buyer.register", "buyer", buyer.id)
            db.commit()
        except IntegrityError:  # the same phone, or the same new id, at the same moment
            db.rollback()
            continue
        return _session(db, user)
    raise ApiError(503, "try_again")
