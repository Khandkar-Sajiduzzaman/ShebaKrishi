"""Place and read orders (architecture.md section 6; notes/dec15-contracts.md).

Money is integer poisha, weight integer grams. Rounding is half up on every line, then the platform takes the rest.
"""
import time
import uuid
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import clock, pricing
from ..audit import audit
from ..config import VAN_CAPACITY_G
from ..db import next_id
from ..errors import ApiError
from ..lots.state import move
from ..models import (Buyer, Crop, DeliveryRun, Farmer, Hub, HubAgent, LedgerEntry, Lot, Order, OrderAllocation,
                      Payout, Stop, User)
from .pooling import InsufficientSupply, PoolLot, pool

HUB_FEE_POISHA_PER_KG = 100  # margin lines: hub 100 + delivery 200 + platform 300 (models.GradePrice)
DELIVERY_POISHA_PER_KG = 200


def rhu(grams: int, poisha_per_kg: int) -> int:
    """Round half up of grams x price / 1000, integers only."""
    return (grams * poisha_per_kg + 500) // 1000


def grams_of(kg: float) -> int:
    g = (Decimal(str(kg)) * 1000).to_integral_value(rounding=ROUND_HALF_UP)
    if not 0 < g <= 10**9:  # 1,000 t: stops absurd values before they reach the pool
        raise ApiError(422, "invalid_kg")
    return int(g)


def buyer_of(db: Session, user: User) -> Buyer:
    b = db.scalars(select(Buyer).where(Buyer.user_id == user.id)).first()
    if not b:
        raise ApiError(403, "forbidden")
    return b


def _existing(db: Session, buyer_id: str, key: str) -> Order | None:
    return db.scalars(select(Order).where(Order.buyer_id == buyer_id, Order.idempotency_key == key)).first()


def _split_lot(db: Session, lot: Lot, take_g: int, user: User) -> None:
    """Keep take_g in `lot` and put the rest back on the shelf as a new listed lot with the same grade and price."""
    rest = Lot(id=next_id(db, Lot, "L", 1001), client_lot_id="split-" + uuid.uuid4().hex, hub_id=lot.hub_id,
               farmer_id=lot.farmer_id, crop_id=lot.crop_id, weight_g=lot.weight_g - take_g, photo_key=lot.photo_key,
               state="listed", grade=lot.grade, farmer_price_poisha=lot.farmer_price_poisha,
               graded_at=lot.graded_at, parent_lot_id=lot.id)
    db.add(rest)
    audit(db, user, "lot.split", "lot", lot.id, {"weightG": lot.weight_g}, {"weightG": take_g, "restLot": rest.id})
    lot.weight_g = take_g
    db.flush()


def _try_place(db: Session, user: User, buyer: Buyer, crop: str, grade: str, grams: int, key: str) -> Order:
    gp = pricing.grade_price(db, crop, grade)
    if not gp:
        raise ApiError(409, "no_price", f"no {crop} grade {grade} price has been entered yet")
    lots = db.scalars(select(Lot).where(Lot.state == "listed", Lot.crop_id == crop, Lot.grade == grade)
                      .order_by(Lot.id).with_for_update(skip_locked=True)).all()  # no-op on SQLite
    by_id = {lot.id: lot for lot in lots}
    hubs = {h.id: h for h in db.scalars(select(Hub))}
    now = datetime.now(timezone.utc)
    try:
        plan = pool([PoolLot(lot.id, lot.hub_id, lot.farmer_id, lot.weight_g, lot.graded_at) for lot in lots],
                    {h.id: (h.lat, h.lng) for h in hubs.values()}, (buyer.lat, buyer.lng), grams, now,
                    db.get(Crop, crop).freshness_hours)
    except InsufficientSupply as e:
        raise ApiError(409, "insufficient_supply", "not enough fresh stock", {"availableKg": e.available_g / 1000})

    # money: each line rounded half up, platform takes the rest
    farmers = [(by_id[i].farmer_id, take, rhu(take, by_id[i].farmer_price_poisha)) for i, take in plan]
    hub_g: dict[str, int] = {}
    for i, take in plan:
        hub_g[by_id[i].hub_id] = hub_g.get(by_id[i].hub_id, 0) + take
    hub_lines = {h: rhu(g, HUB_FEE_POISHA_PER_KG) for h, g in hub_g.items()}
    total, delivery = rhu(grams, gp.buyer_price_poisha), rhu(grams, DELIVERY_POISHA_PER_KG)
    platform = total - sum(a for *_, a in farmers) - sum(hub_lines.values()) - delivery
    if platform < 0:  # lots locked at a higher farmer price than today's margin allows: ask the buyer to look again
        raise ApiError(409, "price_changed", "price moved", {"price": gp.buyer_price_poisha / 100})

    order = Order(id=next_id(db, Order, "ORD", 2291), buyer_id=buyer.id, crop_id=crop, grade=grade, weight_g=grams,
                  buyer_price_poisha=gp.buyer_price_poisha, farmer_price_poisha=gp.farmer_price_poisha,
                  delivery_fee_poisha=0, state="placed", idempotency_key=key)
    db.add(order)
    db.flush()
    for lot_id, take in plan:
        lot = by_id[lot_id]
        if take < lot.weight_g:
            _split_lot(db, lot, take, user)
        db.add(OrderAllocation(order_id=order.id, lot_id=lot.id, weight_g=take))
        move(db, lot, "allocated", user, "order.allocate", order=order.id, weightG=take)
    entries = [("buyer:" + buyer.id, -total, "order_charge")]
    entries += [("farmer:" + f, a, "farmer_share") for f, _, a in farmers]
    entries += [("hub:" + h, a, "hub_fee") for h, a in hub_lines.items()]
    entries += [("delivery", delivery, "delivery_fee"), ("platform", platform, "platform_fee")]
    if sum(a for _, a, _ in entries) != 0:  # not an assert: python -O strips those and would commit bad money
        raise ApiError(500, "ledger_unbalanced")
    for account, amount, kind in entries:
        db.add(LedgerEntry(txn_id=order.id, account=account, amount_poisha=amount, order_id=order.id, kind=kind))
    audit(db, user, "order.place", "order", order.id, None,
          {"crop": crop, "grade": grade, "weightG": grams, "totalPoisha": total, "lots": [l for l, _ in plan]})
    db.commit()
    return order


def place(db: Session, user: User, crop: str, grade: str, kg: float, key: str) -> tuple[Order, bool]:
    """Returns (order, created). Same (buyer, key) again returns the first order untouched."""
    buyer = buyer_of(db, user)
    if old := _existing(db, buyer.id, key):
        return old, False
    if not db.get(Crop, crop):
        raise ApiError(422, "unknown_crop")
    grams = grams_of(kg)
    if grams > VAN_CAPACITY_G:
        raise ApiError(409, "over_capacity", "order is heavier than one van", {"maxKg": VAN_CAPACITY_G / 1000})
    empty = None
    for _ in range(5):
        try:
            return _try_place(db, user, buyer, crop, grade, grams, key), True
        except IntegrityError:  # same key sent twice at once, or two orders raced for one lot
            db.rollback()
            if old := _existing(db, buyer.id, key):
                return old, False
        except ApiError as e:
            # SKIP LOCKED hides lots another order is holding, so a racing buyer sees "no stock" while stock
            # exists. Roll back for a fresh snapshot and look again; real emptiness still ends in a 409.
            if e.code != "insufficient_supply":
                raise
            db.rollback()
            empty = e
            time.sleep(0.05)
    raise empty or ApiError(503, "try_again")


def deliver(db: Session, user: User, order_id: str) -> Order:
    """Buyer, a hub agent of one of the order's hubs, or an admin confirms delivery. Same call again changes nothing."""
    order = db.get(Order, order_id, with_for_update=True)  # row lock: two confirms at once run one after the other
    if not order or (user.role == "buyer" and order.buyer_id != buyer_of(db, user).id):
        raise ApiError(404, "order_not_found")  # 404 for someone else's order, as get_order does
    lots = db.scalars(select(Lot).join(OrderAllocation, OrderAllocation.lot_id == Lot.id)
                      .where(OrderAllocation.order_id == order.id).order_by(Lot.id)).all()
    if user.role == "hub_agent":
        agent = db.get(HubAgent, user.id)
        if not agent or agent.hub_id not in {lot.hub_id for lot in lots}:
            raise ApiError(403, "forbidden")
    if order.state == "delivered":
        return order
    if order.state == "cancelled":
        raise ApiError(409, "order_cancelled")
    for lot in lots:
        if lot.state == "allocated":  # a lot a hub agent already picked skips this step
            move(db, lot, "picked", user, "lot.pick", order=order.id)
        move(db, lot, "delivered", user, "lot.deliver", order=order.id)
    audit(db, user, "order.deliver", "order", order.id, {"state": order.state}, {"state": "delivered"})
    order.state = "delivered"
    db.commit()
    return order


def cancel(db: Session, user: User, order_id: str) -> Order:
    """The buyer or an admin cancels before a van is planned. Same call again changes nothing.

    Lots go back on the shelf at their locked farmer price; the ledger keeps the sale and gains equal opposite entries.
    """
    order = db.get(Order, order_id, with_for_update=True)  # the planner skips locked orders, so only one of us wins
    if not order or (user.role == "buyer" and order.buyer_id != buyer_of(db, user).id):
        raise ApiError(404, "order_not_found")
    if order.state == "cancelled":
        return order
    allocs = db.scalars(select(OrderAllocation).where(OrderAllocation.order_id == order.id)
                        .order_by(OrderAllocation.lot_id)).all()
    lots = [db.get(Lot, a.lot_id, with_for_update=True) for a in allocs]
    if order.state != "placed" or any(lot.state != "allocated" for lot in lots):
        raise ApiError(409, "too_late_to_cancel", "a van is already planned for this order", {"state": order.state})
    for a, lot in zip(allocs, lots):
        move(db, lot, "listed", user, "order.release", order=order.id)
        db.delete(a)
    for e in db.scalars(select(LedgerEntry).where(LedgerEntry.txn_id == order.id)).all():
        db.add(LedgerEntry(txn_id="cancel:" + order.id, account=e.account, amount_poisha=-e.amount_poisha,
                           order_id=order.id, kind="reversal_" + e.kind))
    audit(db, user, "order.cancel", "order", order.id, {"state": order.state},
          {"state": "cancelled", "lots": [lot.id for lot in lots]})
    order.state = "cancelled"
    db.commit()
    return order


def listing(db: Session, user: User) -> list[dict]:
    """Newest first: a buyer's own orders, or everyone's for an admin."""
    q = select(Order, Buyer.business_name).join(Buyer, Buyer.id == Order.buyer_id)
    if user.role == "buyer":
        q = q.where(Order.buyer_id == buyer_of(db, user).id)
    # shortcut: newest 50 only, add paging when a buyer has more
    rows = db.execute(q.order_by(Order.created_at.desc(), Order.id.desc()).limit(50)).all()
    return [{"id": o.id, "buyer": name, "crop": o.crop_id, "grade": o.grade, "kg": o.weight_g / 1000,
             "totalPoisha": rhu(o.weight_g, o.buyer_price_poisha), "state": o.state,
             "date": clock.day_of(o.created_at).isoformat()} for o, name in rows]


def _stamp(dt: datetime) -> str:
    t = (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(clock.DHAKA)
    return f"{t.hour % 12 or 12}:{t.minute:02d} {'AM' if t.hour < 12 else 'PM'}"


def _timeline(db: Session, order: Order, lots: int, hubs: int) -> list[dict]:
    """Only what the database recorded. `label` is English; screens translate from `event`."""
    rows = [(order.created_at, "placed", "Order placed", {})]
    if lots:
        rows.append((order.created_at, "pooled", f"Pooled from {lots} lots at {hubs} hubs", {"lots": lots, "hubs": hubs}))
    run = db.scalars(select(DeliveryRun).join(Stop, Stop.run_id == DeliveryRun.id)
                     .where(Stop.order_id == order.id)).first()
    if run:
        rows.append((run.created_at, "scheduled", f"Van planned, {run.id}", {"run": run.id}))
    if order.state in ("delivered", "cancelled"):
        rows.append((order.updated_at, order.state, order.state.capitalize(), {}))
    payouts = db.scalars(select(Payout).where(Payout.order_id == order.id)).all()
    if payouts and all(p.state == "succeeded" for p in payouts):
        rows.append((max(p.updated_at for p in payouts), "paid", "Farmers paid", {}))
    return [{"time": _stamp(at), "label": label, "done": True, "current": i == len(rows) - 1, "event": event, **extra}
            for i, (at, event, label, extra) in enumerate(rows)]


def view(db: Session, order: Order) -> dict:
    """The shape of frontend/src/demo/market.json `order` plus split and route (dec15-contracts.md)."""
    buyer, crop = db.get(Buyer, order.buyer_id), order.crop_id
    allocs = db.scalars(select(OrderAllocation).where(OrderAllocation.order_id == order.id)
                        .order_by(OrderAllocation.id)).all()
    pool_rows, hubs_used = [], []
    for a in allocs:
        lot = db.get(Lot, a.lot_id)
        f, h = db.get(Farmer, lot.farmer_id), db.get(Hub, lot.hub_id)
        pool_rows.append({"farmer": f.name_en, "hub": h.name, "kg": a.weight_g / 1000, "lot": lot.id})
        if h not in hubs_used:
            hubs_used.append(h)
    # The ledger is the bill. A cancelled order has no allocations left, but its sale entries stay.
    paid: dict[str, int] = {}
    for e in db.scalars(select(LedgerEntry).where(LedgerEntry.txn_id == order.id)):
        paid[e.kind] = paid.get(e.kind, 0) + e.amount_poisha
    hub_pos = [[h.lat, h.lng] for h in hubs_used]
    return {"id": order.id, "buyer": buyer.business_name, "crop": crop, "grade": order.grade,
            "kg": order.weight_g / 1000, "price": order.buyer_price_poisha / 100,
            "farmerPrice": round(paid["farmer_share"] * 1000 / order.weight_g) / 100,
            "deliveryFee": paid["delivery_fee"] / 100, "state": order.state, "pool": pool_rows,
            "deliveredAt": _stamp(order.updated_at) if order.state == "delivered" else None,
            "split": {"totalPoisha": -paid["order_charge"], "farmersPoisha": paid["farmer_share"],
                      "hubPoisha": paid["hub_fee"], "deliveryPoisha": paid["delivery_fee"],
                      "platformPoisha": paid["platform_fee"]},
            "timeline": _timeline(db, order, len(allocs), len(hubs_used)),
            # shortcut: no live van position yet, so it is drawn at the first hub
            "route": {"done": [hub_pos[0]], "todo": [hub_pos[0], *hub_pos[1:], [buyer.lat, buyer.lng]],
                      "hubs": [{"name": h.name, "pos": [h.lat, h.lng]} for h in hubs_used], "van": hub_pos[0],
                      "buyer": {"name": buyer.business_name, "pos": [buyer.lat, buyer.lng]}} if hub_pos else None}
