"""Admin overview: this month's numbers, tomato price by week, and hubs. None means not measured yet, never zero."""
from collections import defaultdict
from datetime import datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import clock, pricing
from .audit import audit
from .deps import get_db, require_role
from .errors import ApiError
from .identity import NEW_PHONE
from .models import Hub, HubAgent, Lot, Order, OrderAllocation, Payout, User
from .orders.service import rhu

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])
WEEKS = 8


def _utc(day):
    """Dhaka midnight as UTC: SQLite drops the offset, so the bound must already be UTC."""
    return datetime.combine(day, time(), clock.DHAKA).astimezone(timezone.utc)


def _mean(pairs):
    """Weighted mean of (grams, value) pairs, None when there are none."""
    grams = sum(g for g, _ in pairs)
    return sum(g * v for g, v in pairs) / grams if grams else None


@router.get("/overview")
def overview(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    today = clock.today()
    month = today.replace(day=1)
    week = today - timedelta(days=today.weekday())
    orders = db.execute(select(Order.weight_g, Order.buyer_price_poisha)
                        .where(Order.created_at >= _utc(month), Order.state != "cancelled")).all()
    farmers = db.scalar(select(func.count(func.distinct(Lot.farmer_id)))
                        .where(Lot.created_at >= _utc(month), Lot.state != "withdrawn"))
    paid = db.scalar(select(func.coalesce(func.sum(Payout.amount_poisha), 0))
                     .where(Payout.state == "succeeded", Payout.updated_at >= _utc(month)))

    # shortcut: bucketed by the day the order was placed, switch when orders store a delivery time
    sold = db.execute(select(Order.crop_id, Order.created_at, Order.farmer_price_poisha, OrderAllocation.weight_g,
                             Lot.hub_id, Lot.created_at)
                      .join(OrderAllocation, OrderAllocation.order_id == Order.id)
                      .join(Lot, Lot.id == OrderAllocation.lot_id)
                      .where(Order.state == "delivered",
                             Order.created_at >= _utc(week - timedelta(weeks=WEEKS - 1)))).all()
    quotes, compared, weekly = {}, [], defaultdict(list)
    for crop, ordered_at, price, grams, hub, received_at in sold:
        key = (hub, crop, clock.day_of(received_at))
        if key not in quotes:
            quotes[key] = pricing.paikar_poisha(db, *key)
        paikar, day = quotes[key], clock.day_of(ordered_at)
        if paikar and day >= month:
            compared.append((grams, price, paikar))
        if crop == "tomato":
            weekly[day - timedelta(days=day.weekday())].append((grams, price, paikar))

    def taka(rows, i):
        mean = _mean([(r[0], r[i]) for r in rows if r[i]])
        return None if mean is None else round(mean / 100, 1)

    ours, theirs = _mean([(g, p) for g, p, _ in compared]), _mean([(g, q) for g, _, q in compared])
    received = {hub: (n, g) for hub, n, g in db.execute(
        select(Lot.hub_id, func.count(func.distinct(Lot.farmer_id)), func.sum(Lot.weight_g))
        .where(Lot.created_at >= _utc(week), Lot.state != "withdrawn").group_by(Lot.hub_id))}
    return {
        "kpis": {"orderValue": sum(rhu(g, p) for g, p in orders) / 100, "orders": len(orders),
                 "activeFarmers": farmers, "paidToFarmers": paid / 100,
                 "upliftPct": round((ours / theirs - 1) * 100) if theirs else None},
        "weekly": [{"week": w.isoformat(), "farmer": taka(rows, 1), "paikar": taka(rows, 2)}
                   for w, rows in sorted(weekly.items())],
        "hubs": [{"id": h.id, "name": h.name, "farmers": received.get(h.id, (0, 0))[0],
                  "kgWeek": received.get(h.id, (0, 0))[1] / 1000} for h in db.scalars(select(Hub).order_by(Hub.id))]}


@router.get("/hub-agents")
def hub_agents(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    rows = db.execute(select(User.phone, Hub.id, Hub.name).join(HubAgent, HubAgent.user_id == User.id)
                      .join(Hub, Hub.id == HubAgent.hub_id).where(User.active).order_by(Hub.id, User.id))
    return [{"phone": phone, "hubId": hub_id, "hub": hub} for phone, hub_id, hub in rows]


class HubAgentIn(BaseModel):
    phone: str = Field(pattern=NEW_PHONE)
    hubId: str = Field(max_length=16)


@router.post("/hub-agents", status_code=201)
def register_hub_agent(body: HubAgentIn, user: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    hub = db.get(Hub, body.hubId)
    if not hub:
        raise ApiError(404, "hub_not_found")
    try:
        agent = User(phone=body.phone, role="hub_agent")
        db.add(agent)
        db.flush()
        db.add(HubAgent(user_id=agent.id, hub_id=hub.id))
        audit(db, user, "hub_agent.register", "user", str(agent.id), None, {"hubId": hub.id})
        db.commit()
    except IntegrityError:  # phone is unique: it already belongs to someone
        db.rollback()
        raise ApiError(409, "phone_taken")
    return {"phone": body.phone, "hubId": hub.id, "hub": hub.name}
