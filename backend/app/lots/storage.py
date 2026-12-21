"""Lot photos, kept in the database (table lot_photos). Render's disk is wiped on every deploy, so a file on disk
would disappear while the lot row that points at it stayed. One photo per lot; a retake replaces it."""
from sqlalchemy.orm import Session

from ..models import LotPhoto


def put(db: Session, lot_id: str, data: bytes) -> None:
    row = db.get(LotPhoto, lot_id)
    if row:
        row.data = data
    else:
        db.add(LotPhoto(lot_id=lot_id, data=data))


def read(db: Session, lot_id: str) -> bytes:
    row = db.get(LotPhoto, lot_id)
    if row is None:
        raise FileNotFoundError(lot_id)
    return row.data
