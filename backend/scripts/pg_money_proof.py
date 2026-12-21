"""Prove the money races on a real Postgres: idempotency, oversell, buyer burst, double payout.

FOR UPDATE / SKIP LOCKED are no-ops on SQLite, so the pytest suite cannot exercise them. This script
runs the real place(), deliver() and payouts.run() from concurrent threads against a local Postgres.

Run:  python backend/scripts/pg_money_proof.py postgresql+psycopg://...@localhost:5432/sheba_test
Or set SHEBA_TEST_PG_URL. With no URL it skips (exit 0), so it is safe in a SQLite-only CI.
Never point this at Supabase or any shared database: it drops and recreates every table it uses.
"""
import os
import sys
import threading
import uuid
from datetime import datetime, timezone

URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("SHEBA_TEST_PG_URL", "")
if not URL:
    print("skipped: no Postgres URL (pass one as argv[1] or set SHEBA_TEST_PG_URL)")
    sys.exit(0)
if URL.startswith("postgresql://"):
    URL = URL.replace("postgresql://", "postgresql+psycopg://", 1)

os.environ["DATABASE_URL"] = URL
os.environ.setdefault("JWT_SECRET", "0" * 32)
os.environ.setdefault("OTP_DEMO_MODE", "true")

import sqlalchemy as sa
from sqlalchemy.orm import sessionmaker

from app.errors import ApiError
from app.models import Base, Buyer, LedgerEntry, Lot, Order, OrderAllocation, Payout, User
from app.orders.service import deliver, place
from app.payouts.service import run as payout_run
from app.seed import seed

engine = sa.create_engine(URL, pool_pre_ping=True)
Session = sessionmaker(engine, expire_on_commit=False)


def reset():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with Session() as s:
        seed(s)


def make_lot(weight_kg: float, grade: str = "A", crop: str = "tomato", farmer: str = "F-101", hub: str = "H-1") -> str:
    from app.models import GradePrice
    with Session() as s:
        gp = s.scalars(sa.select(GradePrice).where(GradePrice.crop_id == crop, GradePrice.grade == grade)
                       .order_by(GradePrice.date.desc())).first()
        lot = Lot(id="L-PROOF-" + uuid.uuid4().hex[:8], client_lot_id="proof-" + uuid.uuid4().hex, hub_id=hub,
                  farmer_id=farmer, crop_id=crop, weight_g=int(weight_kg * 1000), photo_key="proof.jpg",
                  state="listed", grade=grade, farmer_price_poisha=gp.farmer_price_poisha,
                  graded_at=datetime.now(timezone.utc))
        s.add(lot)
        s.commit()
        return lot.id


def make_buyer(n: int) -> int:
    with Session() as s:
        u = User(phone=f"+880199900{n:04d}", role="buyer")
        s.add(u)
        s.flush()
        s.add(Buyer(id=f"B-PROOF-{n}", user_id=u.id, business_name=f"Proof Buyer {n}", address="Dhaka",
                    lat=23.794, lng=90.405))
        s.commit()
        return u.id


def race(jobs):
    """Run callables at the same instant, each on its own session. Returns [(ok, value_or_error)]."""
    barrier = threading.Barrier(len(jobs))
    out = [None] * len(jobs)

    def wrap(i, fn):
        with Session() as s:
            barrier.wait()
            try:
                out[i] = (True, fn(s))
            except Exception as e:  # noqa: BLE001 - the proof reports what the caller would see
                out[i] = (False, e)

    threads = [threading.Thread(target=wrap, args=(i, fn)) for i, fn in enumerate(jobs)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)
    assert all(r is not None for r in out), "a racing thread hung"
    return out


def buyer_user(s, user_id):
    return s.get(User, user_id)


def proof_idempotency():
    reset()
    make_lot(100)
    uid = make_buyer(1)
    key = "proof-key-1"
    res = race([lambda s: place(s, buyer_user(s, uid), "tomato", "A", 10.0, key) for _ in range(2)])
    ok = [r for r in res if r[0]]
    assert len(ok) == 2, f"both calls should succeed, got {res}"
    ids = {r[1][0].id for r in ok}
    assert len(ids) == 1, f"same key produced two orders: {ids}"
    with Session() as s:
        n = s.scalar(sa.select(sa.func.count()).select_from(Order))
        assert n == 1, f"expected 1 order row, got {n}"
    print("proof 1 (idempotency): two concurrent same-key places -> one order            PASS")


def proof_no_oversell():
    reset()
    make_lot(100)
    u1, u2 = make_buyer(1), make_buyer(2)
    res = race([lambda s: place(s, buyer_user(s, u1), "tomato", "A", 100.0, "proof-a"),
                lambda s: place(s, buyer_user(s, u2), "tomato", "A", 100.0, "proof-b")])
    wins = [r for r in res if r[0]]
    losses = [r for r in res if not r[0]]
    assert len(wins) == 1, f"exactly one buyer may take the last lot, got {res}"
    assert isinstance(losses[0][1], ApiError) and losses[0][1].code == "insufficient_supply", \
        f"loser should see insufficient_supply, got {losses[0][1]!r}"
    with Session() as s:
        allocated = s.scalar(sa.select(sa.func.coalesce(sa.func.sum(OrderAllocation.weight_g), 0)))
        assert allocated == 100_000, f"allocated {allocated} g from a 100 kg lot"
    print("proof 2 (oversell): two buyers race the last lot -> one wins, stock intact    PASS")


def proof_burst():
    reset()
    make_lot(1000)
    uids = [make_buyer(i) for i in range(1, 9)]
    res = race([(lambda uid: (lambda s: place(s, buyer_user(s, uid), "tomato", "A", 10.0, f"burst-{uid}")))(u)
                for u in uids])
    fails = [r[1] for r in res if not r[0]]
    assert not fails, f"8 buyers, 1000 kg stock, all should succeed; failures: {fails!r}"
    with Session() as s:
        n = s.scalar(sa.select(sa.func.count()).select_from(Order))
        assert n == 8, f"expected 8 orders, got {n}"
    print("proof 3 (burst): 8 concurrent buyers on ample stock -> 8 orders, no 503       PASS")


def proof_double_payout():
    reset()
    make_lot(100)
    uid = make_buyer(1)
    with Session() as s:
        order, _ = place(s, buyer_user(s, uid), "tomato", "A", 100.0, "pay-1")
        oid = order.id
    with Session() as s:
        deliver(s, buyer_user(s, uid), oid)
    res = race([lambda s: payout_run(s), lambda s: payout_run(s)])
    assert all(r[0] for r in res), f"payout runs failed: {res}"
    with Session() as s:
        payouts = s.scalars(sa.select(Payout)).all()
        assert len(payouts) == 1, f"one farmer, one payout expected; got {len(payouts)}"
        clearing = s.scalar(sa.select(sa.func.coalesce(sa.func.sum(LedgerEntry.amount_poisha), 0))
                            .where(LedgerEntry.kind == "payout_clearing"))
        paid_out = s.scalar(sa.select(sa.func.coalesce(sa.func.sum(LedgerEntry.amount_poisha), 0))
                            .where(LedgerEntry.kind == "payout"))
        assert clearing == -paid_out == payouts[0].amount_poisha, "payout ledger does not balance"
        share = s.scalar(sa.select(sa.func.sum(LedgerEntry.amount_poisha))
                         .where(LedgerEntry.order_id == oid, LedgerEntry.kind == "farmer_share"))
        assert clearing == share, f"paid {clearing} but the farmer share was {share}"
    print("proof 4 (double payout): two concurrent runs -> one payout, ledger balances   PASS")


if __name__ == "__main__":
    try:
        proof_idempotency()
        proof_no_oversell()
        proof_burst()
        proof_double_payout()
        print("ALL MONEY PROOFS PASSED on", URL.split("@")[-1])
    finally:
        Base.metadata.drop_all(engine)