"""Admin route planning and model metrics endpoints (P2)."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.deps import get_db, require_role
from app.errors import ApiError
from app.models import DeliveryRun, Hub, Order, Stop, User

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


# The words AdminDashboard.jsx shows. It colours only the last three; "Planned" gets the plain badge.
RUN_STATUS = {"planned": "Planned", "loading": "Loading", "on_the_way": "On the way", "delivered": "Delivered"}


def _run_number(run_id: str) -> int:
    return int(run_id[4:]) if run_id[4:].isdigit() else 0  # "RUN-99" must sort below "RUN-100"; strings would not


@router.get("/runs")
def list_runs(
    _: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    """Read-only. Same keys as the runs in frontend/src/mock/admin.json: id, hubs, drops, kg, status. Newest first."""
    hub_names = {h.id: h.name.removesuffix(" Hub") for h in db.scalars(select(Hub))}
    weights = {o.id: o.weight_g for o in db.scalars(select(Order))}
    stops: dict[str, list[Stop]] = {}
    for st in db.scalars(select(Stop).order_by(Stop.run_id, Stop.seq)):
        stops.setdefault(st.run_id, []).append(st)
    runs = sorted(db.scalars(select(DeliveryRun)), key=lambda r: _run_number(r.id), reverse=True)
    out = []
    for r in runs:
        mine = stops.get(r.id, [])
        drops = [s for s in mine if s.kind == "drop"]
        out.append({
            "id": r.id,
            "hubs": ", ".join(hub_names[s.hub_id] for s in mine if s.kind == "pickup" and s.hub_id in hub_names),
            "drops": len(drops),
            "kg": sum(weights.get(s.order_id, 0) for s in drops) / 1000,
            "status": RUN_STATUS[r.state],
        })
    return {"runs": out, "count": len(out)}


@router.get("/models/metrics")
def admin_model_metrics(
    _: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return {
        "forecast": forecast_metrics_summary(db) if forecast_metrics_summary else None,
        "routing": routing_metrics_summary(db),
    }
