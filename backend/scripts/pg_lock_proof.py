"""Prove the routing row-lock on a real Postgres: the lost-update guard and SKIP LOCKED.

The app's FOR UPDATE / SKIP LOCKED clauses are no-ops on SQLite, so the test suite cannot
exercise them. This script runs the exact plan-side select (routing.py:_load_order_specs)
and the real deliver() against a local Postgres and asserts the lock semantics.

Run:  python backend/scripts/pg_lock_proof.py postgresql+psycopg://...@localhost:5432/sheba_test
Or set SHEBA_TEST_PG_URL. With no URL it skips (exit 0), so it is safe in a SQLite-only CI.
Never point this at Supabase or any shared database: it creates and deletes fixture rows.
"""
import os
import sys
import threading
import time

URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("SHEBA_TEST_PG_URL", "")
if not URL:
    print("skipped: no Postgres URL (pass one as argv[1] or set SHEBA_TEST_PG_URL)")
    sys.exit(0)
if URL.startswith("postgresql://"):
    URL = URL.replace("postgresql://", "postgresql+psycopg://", 1)

os.environ["DATABASE_URL"] = URL  # app.db builds its engine at import; keep it on the local PG
os.environ.setdefault("JWT_SECRET", "0" * 32)
os.environ.setdefault("OTP_DEMO_MODE", "true")

import sqlalchemy as sa
from sqlalchemy.orm import sessionmaker

from app.models import AuditLog, Base, Buyer, Crop, Order, User
from app.orders.service import deliver

engine = sa.create_engine(URL, pool_pre_ping=True)
Session = sessionmaker(engine, expire_on_commit=False)
Base.metadata.create_all(engine)

OID, BID, CID = "ORD-PROOF-1", "B-PROOF", "tomato"


def seed():
    cleanup()
    with Session() as s:
        s.add(User(id=999001, phone="+8801999000001", role="buyer"))
        s.add(Crop(id=CID, name_en="Tomato", name_bn="টমেটো", color="#e23b2e", freshness_hours=48))
        s.flush()
        s.add(Buyer(id=BID, user_id=999001, business_name="Proof Buyer", address="Dhaka", lat=23.8, lng=90.4))
        s.flush()
        s.add(Order(id=OID, buyer_id=BID, crop_id=CID, grade="B", weight_g=1000,
                    buyer_price_poisha=4600, farmer_price_poisha=4000, state="placed", idempotency_key="proof-1"))
        s.commit()


def reset_state(state="placed"):
    with Session() as s:
        s.get(Order, OID).state = state
        s.commit()


def final_state():
    with Session() as s:
        return s.get(Order, OID).state


def plan_select(s, lock):
    q = sa.select(Order).where(Order.state == "placed").order_by(Order.id)
    if lock:
        q = q.with_for_update(skip_locked=True)  # the fixed routing.py line
    return s.scalars(q).all()


def deliver_in_thread(result):
    def run():
        with Session() as s:
            u = s.get(User, 999001)
            result["order"] = deliver(s, u, OID)
            result["done"] = True
    t = threading.Thread(target=run)
    t.start()
    return t


def proof_before():
    """Old code (no lock): deliver commits 'delivered', then plan overwrites 'scheduled' -> lost update."""
    reset_state()
    with Session() as s1:
        plan_select(s1, lock=False)  # plain select, holds no row lock
        result = {}
        t = deliver_in_thread(result)
        t.join(timeout=5)
        assert result.get("done"), "deliver should finish immediately when no lock is held"
        s1.get(Order, OID).state = "scheduled"  # plan's stale write lands after deliver
        s1.commit()
    assert final_state() == "scheduled", "expected the lost-update bug without the lock"
    print("proof 1 (before fix): concurrent deliver overwrites to 'scheduled', delivery lost  PASS")


def proof_after():
    """Fixed code (FOR UPDATE): deliver blocks until plan commits, then correctly lands 'delivered'."""
    reset_state()
    with Session() as s1:
        plan_select(s1, lock=True)  # locks the placed order until commit
        result = {}
        t = deliver_in_thread(result)
        time.sleep(0.5)
        assert not result.get("done"), "deliver must block while the plan holds the row lock"
        s1.get(Order, OID).state = "scheduled"
        s1.commit()  # releases the lock
        t.join(timeout=5)
        assert result.get("done"), "deliver should finish after the plan commits"
    assert final_state() == "delivered", "delivery must survive the concurrent plan"
    print("proof 2 (after fix): deliver blocks, then lands 'delivered', no lost update       PASS")


def proof_skip_locked():
    """Two concurrent plans: the second SKIP LOCKED select skips the locked order -> no double-route."""
    reset_state()
    with Session() as s1:
        first = plan_select(s1, lock=True)
        assert [o.id for o in first] == [OID]
        with Session() as s2:
            second = plan_select(s2, lock=True)
            assert second == [], "a concurrent plan must skip the locked order"
        s1.commit()
    print("proof 3 (skip locked): second plan skips the locked order, no double-route        PASS")


def cleanup():
    with Session() as s:
        s.execute(sa.delete(AuditLog).where(AuditLog.actor_user_id == 999001))
        s.execute(sa.delete(Order).where(Order.id == OID))
        s.execute(sa.delete(Buyer).where(Buyer.id == BID))
        s.execute(sa.delete(User).where(User.id == 999001))
        s.execute(sa.delete(Crop).where(Crop.id == CID))
        s.commit()


if __name__ == "__main__":
    seed()
    try:
        proof_before()
        proof_after()
        proof_skip_locked()
        print("ALL PROOFS PASSED on", URL.split("@")[-1])
    finally:
        cleanup()