"""What a farmer sees of their own account and lots (architecture.md section 4)."""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import clock, pricing
from .deps import get_db, require_role
from .errors import ApiError
from .models import Farmer, Hub, Lot, User

router = APIRouter(prefix="/api/v1/farmers", tags=["farmers"])
# the screens' words: lots.status.* in the frontend i18n
STATUS = {"recorded": "waiting", "needs_review": "waiting", "graded": "graded", "listed": "waiting",
          "allocated": "inOrder", "picked": "inOrder", "delivered": "inOrder", "paid": "paid",
          "withdrawn": "withdrawn"}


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
    out = []
    for lot in lots:
        day = clock.day_of(lot.created_at)
        paikar = pricing.paikar_poisha(db, lot.hub_id, lot.crop_id, day)
        out.append({"id": lot.id, "crop": lot.crop_id, "grade": lot.grade, "kg": lot.weight_g / 1000,
                    "price": lot.farmer_price_poisha and lot.farmer_price_poisha / 100,
                    "paikar": paikar and paikar / 100, "status": STATUS[lot.state], "date": day.isoformat(),
                    "payout": None})  # shortcut: per-lot payout is not wired here; the payout job settles delivered orders
    return out
