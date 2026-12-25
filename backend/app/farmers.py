"""What a farmer sees of their own account and lots (architecture.md section 4)."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import clock, pricing
from .audit import audit
from .deps import get_db, require_role
from .errors import ApiError
from .lots.router import MAX_KG
from .models import Crop, Farmer, Hub, Lot, Order, OrderAllocation, Payout, SellRequest, User
from .orders.service import rhu

router = APIRouter(prefix="/api/v1/farmers", tags=["farmers"])
# the screens' words: lots.status.* in the frontend i18n
STATUS = {"recorded": "waiting", "needs_review": "waiting", "graded": "graded", "listed": "waiting",
          "allocated": "inOrder", "picked": "inOrder", "delivered": "inOrder", "paid": "paid",
          "withdrawn": "withdrawn"}
SELL_DAYS = 7  # ripe produce is gone by then, so an older request is only noise at the hub


def _me(db: Session, user: User) -> Farmer:
    farmer = db.scalars(select(Farmer).where(Farmer.user_id == user.id)).first()
    if not farmer:
        raise ApiError(404, "farmer_not_found")
    return farmer


@router.get("/me")
def me(user: User = Depends(require_role("farmer")), db: Session = Depends(get_db)):
    f = _me(db, user)
    hub = db.get(Hub, f.home_hub_id)
    # shortcut: no farmer location or hub hours in the schema yet; distanceKm stays null, hours are the demo's
    return {"id": f.id, "en": f.name_en, "bn": f.name_bn, "village": f.village,
            "hub": {"id": hub.id, "name": hub.name, "distanceKm": None, "opens": "07:00", "closes": "13:00"}}


@router.get("/me/lots")
def my_lots(user: User = Depends(require_role("farmer")), db: Session = Depends(get_db)):
    f = _me(db, user)
    lots = db.scalars(select(Lot).where(Lot.farmer_id == f.id).order_by(Lot.created_at.desc(), Lot.id.desc()))
    # a payout covers all of the farmer's lots in an order, so each lot shows its own share, rounded as the order did
    payouts = {lot_id: {"amount": rhu(grams, price) / 100, "state": state} for lot_id, grams, price, state in db.execute(
        select(OrderAllocation.lot_id, OrderAllocation.weight_g, Order.farmer_price_poisha, Payout.state)
        .join(Order, Order.id == OrderAllocation.order_id)
        .join(Payout, (Payout.order_id == Order.id) & (Payout.farmer_id == f.id))
        .join(Lot, Lot.id == OrderAllocation.lot_id).where(Lot.farmer_id == f.id))}
    out = []
    for lot in lots:
        day = clock.day_of(lot.created_at)
        paikar = pricing.paikar_poisha(db, lot.hub_id, lot.crop_id, day)
        out.append({"id": lot.id, "crop": lot.crop_id, "grade": lot.grade, "kg": lot.weight_g / 1000,
                    "price": lot.farmer_price_poisha and lot.farmer_price_poisha / 100,
                    "paikar": paikar and paikar / 100, "status": STATUS[lot.state], "date": day.isoformat(),
                    "payout": payouts.get(lot.id)})
    return out


def open_requests():
    """Requests the hub should still act on: told in the last week, and no lot of that crop brought in since."""
    # a lot with a parent is the rest of a split older lot, not something the farmer brought
    brought = select(Lot.id).where(Lot.farmer_id == SellRequest.farmer_id, Lot.crop_id == SellRequest.crop_id,
                                   Lot.created_at >= SellRequest.told_at, Lot.state != "withdrawn",
                                   Lot.parent_lot_id.is_(None))
    since = datetime.now(timezone.utc) - timedelta(days=SELL_DAYS)
    return select(SellRequest).where(SellRequest.told_at >= since, ~brought.exists()).order_by(SellRequest.told_at)


@router.get("/me/sell-requests")
def my_requests(user: User = Depends(require_role("farmer")), db: Session = Depends(get_db)):
    f = _me(db, user)
    return [{"crop": r.crop_id, "kg": r.weight_g / 1000}
            for r in db.scalars(open_requests().where(SellRequest.farmer_id == f.id))]


class SellIn(BaseModel):
    kg: int = Field(ge=1, le=MAX_KG)


@router.put("/me/sell-requests/{crop}")
def want_to_sell(crop: str, body: SellIn, user: User = Depends(require_role("farmer")), db: Session = Depends(get_db)):
    farmer_id = _me(db, user).id
    if not db.get(Crop, crop):
        raise ApiError(422, "unknown_crop")
    for _ in range(2):
        r = db.get(SellRequest, (farmer_id, crop))
        before = r and {"weightG": r.weight_g}
        if r:
            r.weight_g, r.told_at = body.kg * 1000, func.now()
        else:
            db.add(SellRequest(farmer_id=farmer_id, crop_id=crop, weight_g=body.kg * 1000))
        try:
            db.flush()
        except IntegrityError:  # a double tap inserted the same row first; correct that one
            db.rollback()
            continue
        audit(db, user, "sell.request", "farmer", farmer_id, before, {"crop": crop, "weightG": body.kg * 1000})
        db.commit()
        return {"crop": crop, "kg": body.kg}
    raise ApiError(503, "try_again")


@router.delete("/me/sell-requests/{crop}", status_code=204)
def not_selling(crop: str, user: User = Depends(require_role("farmer")), db: Session = Depends(get_db)):
    f = _me(db, user)
    if r := db.get(SellRequest, (f.id, crop)):
        db.delete(r)
        audit(db, user, "sell.cancel", "farmer", f.id, {"crop": crop, "weightG": r.weight_g}, None)
        db.commit()
