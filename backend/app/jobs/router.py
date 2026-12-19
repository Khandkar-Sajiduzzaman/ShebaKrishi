"""Scheduled jobs run by hitting an endpoint (ADR-7), so Render needs no worker. Not part of the public API."""
import secrets

from fastapi import APIRouter, Depends, Header
from sqlalchemy.orm import Session

from ..config import settings
from ..deps import get_db
from ..errors import ApiError
from ..payouts import service as payouts

router = APIRouter(prefix="/internal/jobs", tags=["internal"])
JOBS = {"payout": payouts.run}


@router.post("/{name}", include_in_schema=False)
def run_job(name: str, x_job_token: str = Header(default=""), db: Session = Depends(get_db)):
    # unset JOB_TOKEN rejects everything; compare_digest does not leak how much of the token matched
    if not settings.job_token or not secrets.compare_digest(x_job_token.encode(), settings.job_token.encode()):
        raise ApiError(401, "unauthenticated")
    if name not in JOBS:
        raise ApiError(404, "job_not_found")
    return {"job": name, **JOBS[name](db)}
