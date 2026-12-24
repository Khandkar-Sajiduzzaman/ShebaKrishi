"""Admin's view of farmer payouts, and a button for the same run the scheduled job does (simulated provider, ADR-7)."""
from fastapi import APIRouter, Depends
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..audit import audit
from ..deps import get_db, require_role
from ..models import Farmer, Lot, Order, OrderAllocation, Payout, User
from . import service

router = APIRouter(prefix="/api/v1/admin/payouts", tags=["payouts"])


@router.get("")
def list_payouts(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    due = db.scalar(select(func.count(func.distinct(Order.id)))
                    .join(OrderAllocation, OrderAllocation.order_id == Order.id)
                    .join(Lot, Lot.id == OrderAllocation.lot_id)
                    .where(Order.state == "delivered", Lot.state == "delivered"))
    found = db.execute(select(Payout, Farmer).join(Farmer, Farmer.id == Payout.farmer_id)
                       .order_by(case((Payout.state == "needs_attention", 0), else_=1),
                                 Payout.created_at.desc(), Payout.id.desc()).limit(50))
    # no bKash number or phone here: the screen does not need them
    return {"dueOrders": due, "payouts": [
        {"id": p.id, "order": p.order_id, "farmer": {"en": f.name_en, "bn": f.name_bn},
         "amount": p.amount_poisha / 100, "state": p.state, "reason": p.last_error} for p, f in found]}


@router.post("/run")
def run_payouts(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    # committed first: the run commits order by order, so the trace of who started it must not depend on its end
    audit(db, user, "payout.run", "payout", "all", None, None)
    db.commit()
    return service.run(db)
