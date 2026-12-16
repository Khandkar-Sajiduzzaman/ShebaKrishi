"""Lot state machine. Every state change goes through move() so it is checked and audited."""
from sqlalchemy.orm import Session

from ..audit import audit
from ..errors import ApiError
from ..models import Lot, User

# from-state -> states it may move to; paid and withdrawn are terminal
ALLOWED = {
    "recorded": {"graded", "needs_review", "withdrawn"},
    "needs_review": {"graded", "withdrawn"},
    "graded": {"listed", "recorded", "withdrawn"},  # recorded: the agent retook the photo
    "listed": {"allocated", "withdrawn"},
    "allocated": {"picked", "listed"},  # listed again if the order is cancelled
    "picked": {"delivered"},
    "delivered": {"paid"},
    "paid": set(),
    "withdrawn": set(),
}


def move(db: Session, lot: Lot, to: str, user: User | None, action: str, **extra) -> None:
    if to not in ALLOWED.get(lot.state, set()):
        raise ApiError(409, "illegal_transition", f"lot {lot.id}: {lot.state} -> {to}",
                       {"from": lot.state, "to": to})
    before, lot.state = lot.state, to
    audit(db, user, action, "lot", lot.id, {"state": before}, {"state": to, **extra})
