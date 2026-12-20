from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from .config import settings

engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def next_id(db: Session, model, prefix: str, base: int) -> str:
    head = prefix + "-"
    # shortcut: scans every id per insert (O(n)); fine at demo volume, use a sequence or MAX(id) query if rows grow large
    nums = [int(i[len(head):]) for i in db.scalars(select(model.id)) if i.startswith(head) and i[len(head):].isdigit()]
    return f"{prefix}-{max(nums, default=base - 1) + 1}"  # numeric max+1, not count: a gap or deleted row never collides with a live id
