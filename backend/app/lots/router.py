"""Lots API (architecture.md section 4). Hub agents record and review; admins read."""
import logging
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, File, Form, Header, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import pricing
from ..audit import audit
from ..deps import get_db, require_role
from ..errors import ApiError
from ..models import Crop, Farmer, GradeResult, HubAgent, Lot, User
from . import grading, gradcam
from .state import move
from .storage import store

router = APIRouter(prefix="/api/v1/lots", tags=["lots"])
log = logging.getLogger("lots")
MAX_PHOTO = 5 * 1024 * 1024
MAX_KG = 5000  # one lot; stops typos like 10000 kg
STATUS = {"graded": "graded", "needs_review": "needs_review", "recorded": "waiting"}


def _hub_of(db: Session, user: User) -> str | None:
    row = db.get(HubAgent, user.id)
    return row.hub_id if row else None


def _own_lot(db: Session, user: User, lot_id: str) -> Lot:
    lot = db.get(Lot, lot_id)
    if not lot:
        raise ApiError(404, "lot_not_found")
    if user.role == "hub_agent" and lot.hub_id != _hub_of(db, user):
        raise ApiError(403, "forbidden")
    return lot


def _latest(db: Session, lot_id: str) -> GradeResult | None:
    return db.scalars(select(GradeResult).where(GradeResult.lot_id == lot_id)
                      .order_by(GradeResult.id.desc()).limit(1)).first()


def _summary(db: Session, lot: Lot) -> dict:
    out = {"id": lot.id, "state": lot.state, "status": STATUS.get(lot.state, lot.state)}
    gr = _latest(db, lot.id)
    issue = (gr.photo_quality or {}).get("issue") if gr and lot.state == "recorded" else None
    if issue:
        out["photoIssue"] = issue
    return out


def _next_id(db: Session) -> str:
    return f"L-{1001 + db.scalar(select(func.count()).select_from(Lot))}"  # ids are strings: never sort or max() them


def _grams(kg: str) -> int:
    try:
        g = (Decimal(kg) * 1000).to_integral_value()
    except ArithmeticError:  # InvalidOperation and Overflow (kg="1e999999")
        raise ApiError(422, "invalid_kg")
    if not g.is_finite() or not 0 < g <= MAX_KG * 1000:
        raise ApiError(422, "invalid_kg")
    return int(g)


def _read_jpeg(photo: UploadFile) -> bytes:
    # shortcut: Starlette has already spooled the whole body before this cap runs; needs a hub-agent login. Add a body-size limit at the proxy before launch.
    data = photo.file.read(MAX_PHOTO + 1)
    if len(data) > MAX_PHOTO:
        raise ApiError(413, "photo_too_large")
    if not data.startswith(b"\xff\xd8\xff"):
        raise ApiError(400, "photo_not_jpeg")
    return data


def _apply_grading(db: Session, lot: Lot, user: User, photo: bytes) -> None:
    try:
        r = grading.grade(photo, lot.crop_id)
    except Exception:  # a JPEG the model cannot decode must not 500: the offline queue would retry it forever
        log.exception("grading failed for %s", lot.id)
        r = {"kind": "photo_issue", "issue": "photo_unreadable", "model_version": "error"}
    row = GradeResult(lot_id=lot.id, model_version=r.get("model_version", "unknown"))
    if r["kind"] == "photo_issue":
        row.photo_quality = {"issue": r["issue"]}
        db.add(row)
        return
    row.grade = r["grade"] if r["kind"] == "graded" else None
    row.confidence, row.probabilities = r.get("confidence"), r.get("probabilities")
    row.crop_check, row.photo_quality, row.checks = r.get("crop_check"), r.get("photo_quality"), r.get("checks")
    row.reason = r.get("reason")
    db.add(row)
    if r["kind"] == "graded":
        lot.grade, lot.graded_at = r["grade"], datetime.now(timezone.utc)
        move(db, lot, "graded", user, "lot.graded", grade=lot.grade)
    else:
        move(db, lot, "needs_review", user, "lot.needs_review", reason=r.get("reason"))


@router.post("", status_code=201)
def create_lot(response: Response,
               client_lot_id: str = Form(alias="clientLotId", pattern=r"^[A-Za-z0-9-]{8,40}$"),
               farmer_id: str = Form(alias="farmerId", max_length=16),
               crop: str = Form(max_length=16),
               kg: str = Form(max_length=12),
               photo: UploadFile = File(),
               idempotency_key: str = Header(default="", alias="Idempotency-Key"),
               user: User = Depends(require_role("hub_agent")), db: Session = Depends(get_db)):
    hub_id = _hub_of(db, user)
    if not hub_id:
        raise ApiError(403, "forbidden")
    if idempotency_key != client_lot_id:
        raise ApiError(400, "idempotency_key_mismatch")

    def existing():
        return db.scalars(select(Lot).where(Lot.hub_id == hub_id, Lot.client_lot_id == client_lot_id)).first()

    if lot := existing():  # replay of a queued submission
        response.status_code = 200
        return _summary(db, lot)

    data = _read_jpeg(photo)
    grams = _grams(kg)
    if not db.get(Crop, crop):
        raise ApiError(422, "unknown_crop")
    farmer = db.get(Farmer, farmer_id)
    if not farmer or farmer.home_hub_id != hub_id:
        raise ApiError(422, "unknown_farmer")

    for _ in range(5):
        lot = Lot(id=_next_id(db), client_lot_id=client_lot_id, hub_id=hub_id, farmer_id=farmer_id,
                  crop_id=crop, weight_g=grams, state="recorded")
        db.add(lot)
        try:
            db.flush()
        except IntegrityError:  # same clientLotId sent twice at once, or two lots took the same id
            db.rollback()
            if lot := existing():
                response.status_code = 200
                return _summary(db, lot)
            continue
        break
    else:
        raise ApiError(503, "try_again")
    lot.photo_key = f"lots/{lot.id}/{uuid.uuid4().hex}.jpg"
    store.put(lot.photo_key, data)
    audit(db, user, "lot.create", "lot", lot.id, None, {"state": "recorded", "crop": crop, "weightG": grams})
    _apply_grading(db, lot, user, data)
    db.commit()
    return _summary(db, lot)


def _grade_result(gr: GradeResult | None) -> dict | None:
    return gr and {"modelVersion": gr.model_version, "grade": gr.grade, "confidence": gr.confidence,
                   "probabilities": gr.probabilities, "cropCheck": gr.crop_check,
                   "photoQuality": gr.photo_quality, "checks": gr.checks,
                   "decidedBy": gr.decided_by, "reason": gr.reason}


@router.get("/{lot_id}")
def get_lot(lot_id: str, user: User = Depends(require_role("hub_agent", "admin")), db: Session = Depends(get_db)):
    lot = _own_lot(db, user, lot_id)
    gr = _latest(db, lot.id)
    # Keep the original AI evidence separate from the agent's final decision.
    ai = gr
    if gr and gr.decided_by == "agent":
        ai = db.scalars(select(GradeResult).where(GradeResult.lot_id == lot.id, GradeResult.decided_by == "model")
                        .order_by(GradeResult.id.desc()).limit(1)).first()
    return {**_summary(db, lot), "farmerId": lot.farmer_id, "hubId": lot.hub_id, "crop": lot.crop_id,
            "weightG": lot.weight_g, "grade": lot.grade, "farmerPricePoisha": lot.farmer_price_poisha,
            "photoUrl": store.url(lot.photo_key) if lot.photo_key else None,
            "gradeResult": _grade_result(gr), "aiGradeResult": _grade_result(ai)}


@router.get("/{lot_id}/photo")
def get_photo(lot_id: str, user: User = Depends(require_role("hub_agent", "admin")), db: Session = Depends(get_db)):
    lot = _own_lot(db, user, lot_id)
    if not lot.photo_key:
        raise ApiError(404, "photo_not_found")
    try:
        data = store.read(lot.photo_key)
    except FileNotFoundError:
        raise ApiError(404, "photo_not_found")
    return Response(content=data, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@router.get("/{lot_id}/gradcam")
def get_gradcam(lot_id: str, response: Response,
                user: User = Depends(require_role("hub_agent", "admin")), db: Session = Depends(get_db)):
    lot = _own_lot(db, user, lot_id)
    gr = _latest(db, lot.id)
    if (lot.state != "needs_review" or not gr or gr.model_version != grading.MODEL_VERSION
            or not gr.probabilities or not lot.photo_key):
        raise ApiError(409, "gradcam_not_available")
    try:
        result = gradcam.generate(store.read(lot.photo_key), gr.probabilities)
    except Exception:
        log.exception("Grad-CAM unavailable for %s", lot.id)
        raise ApiError(503, "gradcam_unavailable")
    response.headers["Cache-Control"] = "no-store"
    return result


class ReviewIn(BaseModel):
    grade: str = Field(pattern=r"^[ABC]$")
    reason: str = Field(min_length=1, max_length=200)


@router.post("/{lot_id}/review")
def review_lot(lot_id: str, body: ReviewIn, user: User = Depends(require_role("hub_agent")),
               db: Session = Depends(get_db)):
    lot = _own_lot(db, user, lot_id)
    prev = _latest(db, lot.id)
    if not body.reason.strip():
        raise ApiError(422, "validation_error", "Review reason is required")
    move(db, lot, "graded", user, "lot.review", grade=body.grade, reason=body.reason)  # 409 unless needs_review
    lot.grade, lot.graded_at = body.grade, datetime.now(timezone.utc)
    db.add(GradeResult(lot_id=lot.id, model_version=prev.model_version if prev else "agent", grade=body.grade,
                       decided_by="agent", agent_grade=body.grade, reason=body.reason))
    db.commit()
    return _summary(db, lot)


@router.post("/{lot_id}/publish")
def publish_lot(lot_id: str, user: User = Depends(require_role("hub_agent")), db: Session = Depends(get_db)):
    lot = _own_lot(db, user, lot_id)
    if lot.state == "graded":  # any other state fails in move() with 409 illegal_transition
        gp = pricing.grade_price(db, lot.crop_id, lot.grade)
        if not gp:
            raise ApiError(409, "no_price", f"no {lot.crop_id} grade {lot.grade} price entered in the last 3 days")
        lot.farmer_price_poisha = gp.farmer_price_poisha  # locked here: later price changes do not touch this lot
    move(db, lot, "listed", user, "lot.publish", farmerPricePoisha=lot.farmer_price_poisha)
    db.commit()
    return {**_summary(db, lot), "price": lot.farmer_price_poisha / 100, "farmerPricePoisha": lot.farmer_price_poisha}


@router.post("/{lot_id}/photo")
def retake_photo(lot_id: str, photo: UploadFile = File(), user: User = Depends(require_role("hub_agent")),
                 db: Session = Depends(get_db)):
    lot = _own_lot(db, user, lot_id)
    data = _read_jpeg(photo)
    if lot.state == "recorded":  # the first photo was rejected
        audit(db, user, "lot.photo_retake", "lot", lot.id, {"state": "recorded"}, {"state": "recorded"})
    else:
        move(db, lot, "recorded", user, "lot.photo_retake")  # graded only; 409 for every other state
        lot.grade = lot.graded_at = None
    lot.photo_key = f"lots/{lot.id}/{uuid.uuid4().hex}.jpg"
    store.put(lot.photo_key, data)  # shortcut: the old photo stays in the store, delete it when storage costs matter
    _apply_grading(db, lot, user, data)
    db.commit()
    return _summary(db, lot)
