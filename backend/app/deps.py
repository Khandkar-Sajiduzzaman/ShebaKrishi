import jwt
from fastapi import Depends, Header
from sqlalchemy.orm import Session

from .config import settings
from .db import SessionLocal
from .errors import ApiError
from .models import User


def get_db():
    with SessionLocal() as db:
        yield db


def current_user(authorization: str = Header(default=""), db: Session = Depends(get_db)) -> User:
    if not authorization.startswith("Bearer "):
        raise ApiError(401, "unauthenticated")
    try:
        claims = jwt.decode(authorization[7:], settings.jwt_secret, algorithms=["HS256"],
                            options={"require": ["exp", "sub"]})
        uid = int(claims["sub"])
    except (jwt.PyJWTError, ValueError):
        raise ApiError(401, "invalid_token")
    user = db.get(User, uid)
    if not user or not user.active:
        raise ApiError(401, "invalid_token")
    return user


def require_role(*roles: str):
    """Use as `user = Depends(require_role("hub_agent", "admin"))`."""
    def dep(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise ApiError(403, "forbidden")
        return user
    return dep
