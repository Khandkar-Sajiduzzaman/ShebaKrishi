"""Orders API. Buyers place and read their own orders; admins read all (architecture.md section 4)."""
from fastapi import APIRouter, Depends, Header, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..deps import get_db, require_role
from ..errors import ApiError
from ..models import Order, User
from . import service

router = APIRouter(prefix="/api/v1/orders", tags=["orders"])


class OrderIn(BaseModel):
    crop: str = Field(max_length=16)
    grade: str = Field(pattern=r"^[ABC]$")
    kg: float = Field(gt=0, allow_inf_nan=False)


@router.post("", status_code=201)
def create_order(body: OrderIn, response: Response,
                 idempotency_key: str = Header(alias="Idempotency-Key", pattern=r"^[A-Za-z0-9-]{8,64}$"),
                 user: User = Depends(require_role("buyer")), db: Session = Depends(get_db)):
    order, created = service.place(db, user, body.crop, body.grade, body.kg, idempotency_key)
    if not created:  # replay of a retried request
        response.status_code = 200
    return service.view(db, order)


@router.post("/{order_id}/deliver")
def deliver_order(order_id: str, user: User = Depends(require_role("buyer", "hub_agent", "admin")),
                  db: Session = Depends(get_db)):
    return service.view(db, service.deliver(db, user, order_id))


@router.post("/{order_id}/cancel")
def cancel_order(order_id: str, user: User = Depends(require_role("buyer", "admin")), db: Session = Depends(get_db)):
    return service.view(db, service.cancel(db, user, order_id))


@router.get("")
def list_orders(user: User = Depends(require_role("buyer", "admin")), db: Session = Depends(get_db)):
    return service.listing(db, user)


@router.get("/{order_id}")
def get_order(order_id: str, user: User = Depends(require_role("buyer", "admin")), db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    # 404 (not 403) for someone else's order: do not confirm that the id exists
    if not order or (user.role == "buyer" and order.buyer_id != service.buyer_of(db, user).id):
        raise ApiError(404, "order_not_found")
    return service.view(db, order)
