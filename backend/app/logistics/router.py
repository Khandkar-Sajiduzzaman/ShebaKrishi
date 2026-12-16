"""Admin route planning and model metrics endpoints (P2)."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.deps import get_db, require_role
from app.errors import ApiError
from app.models import User

from .routing import DEFAULT_VAN_CAPACITY_G, plan_delivery_runs, routing_metrics_summary

try:
    from app.market.forecast_job import forecast_metrics_summary
except ImportError:
    forecast_metrics_summary = None

router = APIRouter(prefix="/api/v1/admin", tags=["logistics"])


class PlanRunsIn(BaseModel):
    orderIds: list[str] | None = None
    vanCapacityG: int = Field(default=DEFAULT_VAN_CAPACITY_G, gt=0)


@router.post("/runs/plan")
def plan_runs_endpoint(
    body: PlanRunsIn | None = None,
    user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    payload = body or PlanRunsIn()
    try:
        runs = plan_delivery_runs(
            db,
            order_ids=payload.orderIds,
            van_capacity_g=payload.vanCapacityG,
            actor_user_id=user.id,
        )
    except ValueError as exc:
        raise ApiError(400, "route_plan_invalid", str(exc))
    return {"runs": runs, "count": len(runs)}


@router.get("/models/metrics")
def admin_model_metrics(
    _: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return {
        "forecast": forecast_metrics_summary(db) if forecast_metrics_summary else None,
        "routing": routing_metrics_summary(db),
    }
