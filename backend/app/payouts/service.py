"""Simulator payout (bKash stays a simulator until phase 2). Integer poisha; one payout per (order, farmer).

Safe to run any number of times: the unique idempotency key stops a second payout, and the ledger rows are written
in the same transaction as the Payout row, so they all land or none do.
"""
import logging

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..audit import audit
from ..lots.state import move
from ..models import Farmer, LedgerEntry, Lot, Order, OrderAllocation, Payout, User

log = logging.getLogger("payouts")


def _pay_order(db: Session, order: Order) -> int:
    shares = db.execute(select(LedgerEntry.account, func.sum(LedgerEntry.amount_poisha)).where(
        LedgerEntry.order_id == order.id, LedgerEntry.kind == "farmer_share").group_by(LedgerEntry.account)).all()
    paid = 0
    for account, amount in shares:
        fid = account.split(":", 1)[1]
        key = f"payout:{order.id}:{fid}"
        prior = db.scalars(select(Payout).where(Payout.idempotency_key == key)).first()
        if prior and prior.state != "needs_attention":
            continue  # a flagged payout is retried below once the farmer has a number
        farmer = db.get(Farmer, fid)
        # shortcut: simulator pays to the farmer's login phone when no bKash number is saved, upgrade in phase 2
        number = farmer.bkash_number or (db.get(User, farmer.user_id).phone if farmer.user_id else "")
        if amount > 0 and not number:
            if not prior:
                db.add(Payout(order_id=order.id, farmer_id=fid, amount_poisha=amount, bkash_number="",
                              idempotency_key=key, state="needs_attention", last_error="no bKash number or phone"))
            continue
        if amount > 0:
            if prior:  # retry of a flagged payout: same row, same key, so still one payout per (order, farmer)
                p = prior
                p.bkash_number, p.state, p.last_error = number, "succeeded", None
                p.attempts, p.provider_ref = p.attempts + 1, "SIM-" + key
            else:
                p = Payout(order_id=order.id, farmer_id=fid, amount_poisha=amount, bkash_number=number,
                           idempotency_key=key, state="succeeded", attempts=1, provider_ref="SIM-" + key)
                db.add(p)
            db.flush()
            db.add(LedgerEntry(txn_id=key, account="farmer:" + fid, amount_poisha=-amount, order_id=order.id,
                               payout_id=p.id, kind="payout"))
            db.add(LedgerEntry(txn_id=key, account="bkash_clearing", amount_poisha=amount, order_id=order.id,
                               payout_id=p.id, kind="payout_clearing"))
            audit(db, None, "payout.succeed", "payout", str(p.id), None, {"order": order.id, "farmer": fid,
                                                                          "amountPoisha": amount})
            paid += 1
        lots = db.scalars(select(Lot).join(OrderAllocation, OrderAllocation.lot_id == Lot.id).where(
            OrderAllocation.order_id == order.id, Lot.farmer_id == fid, Lot.state == "delivered")).all()
        for lot in lots:
            move(db, lot, "paid", None, "lot.pay", order=order.id)
    return paid


def run(db: Session) -> dict:
    """Pay every delivered order that still has unpaid lots. One order per transaction."""
    unpaid = select(OrderAllocation.order_id).join(Lot, Lot.id == OrderAllocation.lot_id).where(Lot.state == "delivered")
    done: set[str] = set()
    paid = 0
    while True:
        # SKIP LOCKED: two job runs at once never take the same order (no-op on SQLite)
        order = db.scalars(select(Order).where(Order.state == "delivered", Order.id.in_(unpaid),
                                               Order.id.notin_(done)).order_by(Order.id).limit(1)
                           .with_for_update(skip_locked=True)).first()
        if not order:
            stuck = db.scalar(select(func.count()).select_from(Payout).where(Payout.state == "needs_attention"))
            if stuck:
                log.warning("%s payout(s) need attention: no bKash number or phone", stuck)
            return {"paid": paid, "needsAttention": stuck}
        oid = order.id
        done.add(oid)
        try:
            paid += _pay_order(db, order)
            db.commit()
        except IntegrityError:  # another run paid it first
            db.rollback()
        except Exception:  # one bad order must not stop the rest; it is retried on the next run
            db.rollback()
            log.exception("payout failed for order %s", oid)
