"""Buyer catalogue: listed lots pooled by crop and grade (architecture.md section 4)."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import pricing
from .deps import get_db, require_role
from .models import Lot, User

router = APIRouter(prefix="/api/v1/offers", tags=["offers"])


@router.get("")
def list_offers(crop: str | None = Query(None, max_length=16), grade: str | None = Query(None, pattern=r"^[ABC]$"),
                user: User = Depends(require_role("buyer")), db: Session = Depends(get_db)):
    q = select(Lot).where(Lot.state == "listed")
    if crop:
        q = q.where(Lot.crop_id == crop)
    if grade:
        q = q.where(Lot.grade == grade)
    pools: dict[tuple, list[Lot]] = {}
    for lot in db.scalars(q):
        pools.setdefault((lot.crop_id, lot.grade), []).append(lot)
    out = []
    for (c, g), lots in sorted(pools.items()):
        gp = pricing.grade_price(db, c, g)
        out.append({"id": f"{c}-{g}", "crop": c, "grade": g, "kg": sum(x.weight_g for x in lots) / 1000,
                    "farmers": len({x.farmer_id for x in lots}), "hubs": len({x.hub_id for x in lots}),
                    # shortcut: today's buyer price, not tied to the locked farmer prices; Dec 15 orders must recheck the 600-poisha margin
                    "price": gp and gp.buyer_price_poisha / 100,
                    "gradedAt": max(x.graded_at for x in lots).isoformat()})
    return out
