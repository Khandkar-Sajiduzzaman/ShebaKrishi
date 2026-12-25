"""Hub agent's own hub: today's numbers, its farmers, paikar quotes (architecture.md section 4)."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import clock
from .audit import audit
from .deps import get_db, require_role
from .errors import ApiError
from .farmers import open_requests
from .lots.router import _hub_of
from .models import Crop, Farmer, Lot, PaikarQuote, SellRequest, User

router = APIRouter(prefix="/api/v1/hubs/me", tags=["hubs"])


def _hub(db: Session, user: User) -> str:
    hub_id = _hub_of(db, user)
    if not hub_id:
        raise ApiError(403, "forbidden")
    return hub_id


def _farmer_out(f: Farmer) -> dict:
    return {"id": f.id, "en": f.name_en, "bn": f.name_bn, "village": f.village}


@router.get("/today")
def today(user: User = Depends(require_role("hub_agent")), db: Session = Depends(get_db)):
    hub_id = _hub(db, user)
    since = datetime.now(timezone.utc) - timedelta(days=2)  # coarse DB filter; the Dhaka day is checked below
    lots = [x for x in db.scalars(select(Lot).where(Lot.hub_id == hub_id, Lot.created_at >= since,
                                                     Lot.state != "withdrawn"))
            if clock.day_of(x.created_at) == clock.today()]
    return {"lots": len(lots), "kg": sum(x.weight_g for x in lots) / 1000, "farmers": len({x.farmer_id for x in lots})}


@router.get("/farmers")
def list_farmers(user: User = Depends(require_role("hub_agent")), db: Session = Depends(get_db)):
    rows = db.scalars(select(Farmer).where(Farmer.home_hub_id == _hub(db, user)))
    return [_farmer_out(f) for f in sorted(rows, key=lambda f: (len(f.id), f.id))]  # F-99 before F-100


@router.get("/sell-requests")
def sell_requests(user: User = Depends(require_role("hub_agent")), db: Session = Depends(get_db)):
    """What this hub's farmers want to sell, longest wait first, with the phone number to call."""
    rows = db.execute(open_requests().add_columns(Farmer, User.phone)
                      .join(Farmer, Farmer.id == SellRequest.farmer_id).outerjoin(User, User.id == Farmer.user_id)
                      .where(Farmer.home_hub_id == _hub(db, user)))
    return [{"farmer": _farmer_out(f), "phone": phone, "crop": r.crop_id, "kg": r.weight_g / 1000,
             "date": clock.day_of(r.told_at).isoformat()} for r, f, phone in rows]


class FarmerIn(BaseModel):
    en: str = Field(min_length=1, max_length=80)
    bn: str = Field(default="", max_length=80)
    village: str = Field(min_length=1, max_length=80)
    phone: str = Field(pattern=r"^\+8801[3-9]\d{8}$")  # Bangladesh mobile operators start 013 to 019


@router.post("/farmers", status_code=201)
def register_farmer(body: FarmerIn, user: User = Depends(require_role("hub_agent")), db: Session = Depends(get_db)):
    hub_id = _hub(db, user)
    if db.scalar(select(User.id).where(User.phone == body.phone)):
        raise ApiError(409, "phone_taken")
    for _ in range(5):
        u = User(phone=body.phone, role="farmer")
        db.add(u)
        db.flush()
        # numeric max, not count: seeded ids are not contiguous
        f = Farmer(id=f"F-{max((int(i[2:]) for i in db.scalars(select(Farmer.id))), default=100) + 1}", user_id=u.id,
                   name_en=body.en, name_bn=body.bn or body.en, village=body.village, home_hub_id=hub_id)
        db.add(f)
        try:
            db.flush()
        except IntegrityError:  # two registrations took the same id (or the same phone at once)
            db.rollback()
            if db.scalar(select(User.id).where(User.phone == body.phone)):
                raise ApiError(409, "phone_taken")
            continue
        audit(db, user, "farmer.register", "farmer", f.id, None, {"hubId": hub_id})
        db.commit()
        return _farmer_out(f)
    raise ApiError(503, "try_again")


class QuoteIn(BaseModel):
    crop: str = Field(max_length=16)
    price: Decimal = Field(gt=0, le=100000, decimal_places=2)  # taka per kg


@router.post("/paikar-quotes", status_code=201)
def paikar_quote(body: QuoteIn, user: User = Depends(require_role("hub_agent")), db: Session = Depends(get_db)):
    hub_id = _hub(db, user)
    if not db.get(Crop, body.crop):
        raise ApiError(422, "unknown_crop")
    poisha, day = int(body.price * 100), clock.today()
    q = db.scalars(select(PaikarQuote).where(PaikarQuote.hub_id == hub_id, PaikarQuote.crop_id == body.crop,
                                             PaikarQuote.date == day)).first()
    before = q and {"pricePoisha": q.price_poisha}
    if q:  # a second entry the same day corrects the first
        q.price_poisha, q.reported_by = poisha, user.id
    else:
        db.add(PaikarQuote(hub_id=hub_id, crop_id=body.crop, date=day, price_poisha=poisha, reported_by=user.id))
    audit(db, user, "paikar.quote", "hub", hub_id, before, {"crop": body.crop, "pricePoisha": poisha})
    db.commit()
    return {"crop": body.crop, "price": poisha / 100, "date": day.isoformat()}
