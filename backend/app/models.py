"""All tables (architecture.md section 3). Only P1 edits this file and writes migrations.

Money is integer poisha, weight is integer grams, times are UTC timestamptz.
Other modules import from here: `from app.models import MarketPrice, Base`.
"""
from datetime import date, datetime

import sqlalchemy as sa
from sqlalchemy import ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

ROLES = ("farmer", "hub_agent", "buyer", "admin")
LOT_STATES = ("recorded", "needs_review", "graded", "listed", "allocated", "picked",
              "delivered", "paid", "withdrawn")
GRADES = ("A", "B", "C")


class Base(DeclarativeBase):
    pass


def _ts():
    return mapped_column(sa.DateTime(timezone=True), server_default=sa.func.now())


class Stamped:
    created_at: Mapped[datetime] = _ts()
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now())


def _in(col: str, values) -> sa.CheckConstraint:
    return sa.CheckConstraint(f"{col} IN ({', '.join(repr(v) for v in values)})", name=f"ck_{col}_valid")


# ---- people and places -------------------------------------------------------
class User(Base, Stamped):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str] = mapped_column(sa.String(16), unique=True)  # E.164
    role: Mapped[str] = mapped_column(sa.String(16))
    lang: Mapped[str] = mapped_column(sa.String(2), default="bn")
    active: Mapped[bool] = mapped_column(default=True)
    __table_args__ = (_in("role", ROLES),)


class OtpCode(Base):
    __tablename__ = "otp_codes"
    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str] = mapped_column(sa.String(16), index=True)
    code_hash: Mapped[str] = mapped_column(sa.String(64))  # HMAC-SHA256 keyed hash; never store the code
    expires_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = _ts()


class Hub(Base, Stamped):
    __tablename__ = "hubs"
    id: Mapped[str] = mapped_column(sa.String(16), primary_key=True)  # H-1
    name: Mapped[str] = mapped_column(sa.String(80))
    lat: Mapped[float]
    lng: Mapped[float]
    district_market_id: Mapped[str] = mapped_column(sa.String(40))


class HubAgent(Base, Stamped):
    __tablename__ = "hub_agents"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    hub_id: Mapped[str] = mapped_column(ForeignKey("hubs.id"))


class Farmer(Base, Stamped):
    __tablename__ = "farmers"
    id: Mapped[str] = mapped_column(sa.String(16), primary_key=True)  # F-101
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), unique=True)
    name_en: Mapped[str] = mapped_column(sa.String(80))
    name_bn: Mapped[str] = mapped_column(sa.String(80))
    village: Mapped[str] = mapped_column(sa.String(80))
    home_hub_id: Mapped[str] = mapped_column(ForeignKey("hubs.id"))
    bkash_number: Mapped[str | None] = mapped_column(sa.String(16))
    bkash_verified_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    __table_args__ = (Index("ix_farmer_hub", "home_hub_id"),)


class Buyer(Base, Stamped):
    __tablename__ = "buyers"
    id: Mapped[str] = mapped_column(sa.String(16), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    business_name: Mapped[str] = mapped_column(sa.String(120))
    address: Mapped[str] = mapped_column(sa.String(200))
    lat: Mapped[float]
    lng: Mapped[float]


class Crop(Base, Stamped):
    __tablename__ = "crops"
    id: Mapped[str] = mapped_column(sa.String(16), primary_key=True)  # tomato
    name_en: Mapped[str] = mapped_column(sa.String(40))
    name_bn: Mapped[str] = mapped_column(sa.String(40))
    color: Mapped[str] = mapped_column(sa.String(9))
    freshness_hours: Mapped[int]


# ---- prices ------------------------------------------------------------------
class MarketPrice(Base, Stamped):
    """Raw DAM data. Never edited; corrections are new rows with source='manual'."""
    __tablename__ = "market_prices"
    id: Mapped[int] = mapped_column(primary_key=True)
    market_id: Mapped[str] = mapped_column(sa.String(40))
    crop_id: Mapped[str] = mapped_column(ForeignKey("crops.id"))
    date: Mapped[date]
    wholesale_poisha: Mapped[int]
    retail_poisha: Mapped[int | None]
    source: Mapped[str] = mapped_column(sa.String(8), default="dam")
    __table_args__ = (UniqueConstraint("market_id", "crop_id", "date", "source", name="uq_market_price"),
                      _in("source", ("dam", "manual")))


class PaikarQuote(Base, Stamped):
    __tablename__ = "paikar_quotes"
    id: Mapped[int] = mapped_column(primary_key=True)
    hub_id: Mapped[str] = mapped_column(ForeignKey("hubs.id"))
    crop_id: Mapped[str] = mapped_column(ForeignKey("crops.id"))
    date: Mapped[date]
    price_poisha: Mapped[int]
    reported_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    __table_args__ = (Index("ix_paikar_lookup", "hub_id", "crop_id", "date"),)


class Forecast(Base, Stamped):
    __tablename__ = "forecasts"
    id: Mapped[int] = mapped_column(primary_key=True)
    market_id: Mapped[str] = mapped_column(sa.String(40))
    crop_id: Mapped[str] = mapped_column(ForeignKey("crops.id"))
    run_date: Mapped[date]
    target_date: Mapped[date]
    horizon: Mapped[int]
    price_poisha: Mapped[int]
    low_poisha: Mapped[int]
    high_poisha: Mapped[int]
    model: Mapped[str] = mapped_column(sa.String(16))  # lgbm | last_value | seasonal_naive
    model_version: Mapped[str] = mapped_column(sa.String(40))
    __table_args__ = (sa.CheckConstraint("horizon BETWEEN 1 AND 7", name="ck_horizon"),
                      sa.CheckConstraint("low_poisha <= price_poisha AND price_poisha <= high_poisha",
                                         name="ck_forecast_band"),
                      UniqueConstraint("market_id", "crop_id", "run_date", "horizon", name="uq_forecast"))


class GradePrice(Base, Stamped):
    """buyer - farmer = 600 poisha (hub 100 + delivery 200 + platform 300); A >= B >= C."""
    __tablename__ = "grade_prices"
    id: Mapped[int] = mapped_column(primary_key=True)
    crop_id: Mapped[str] = mapped_column(ForeignKey("crops.id"))
    grade: Mapped[str] = mapped_column(sa.String(1))
    date: Mapped[date]
    farmer_price_poisha: Mapped[int]
    buyer_price_poisha: Mapped[int]
    __table_args__ = (UniqueConstraint("crop_id", "grade", "date", name="uq_grade_price"),
                      _in("grade", GRADES),
                      sa.CheckConstraint("buyer_price_poisha - farmer_price_poisha = 600", name="ck_margin_600"))


# ---- lots and grading --------------------------------------------------------
class Lot(Base, Stamped):
    __tablename__ = "lots"
    id: Mapped[str] = mapped_column(sa.String(16), primary_key=True)  # L-1042
    client_lot_id: Mapped[str] = mapped_column(sa.String(40))  # UUID from the device
    hub_id: Mapped[str] = mapped_column(ForeignKey("hubs.id"))
    farmer_id: Mapped[str] = mapped_column(ForeignKey("farmers.id"))
    crop_id: Mapped[str] = mapped_column(ForeignKey("crops.id"))
    weight_g: Mapped[int]
    photo_key: Mapped[str | None] = mapped_column(sa.String(200))
    state: Mapped[str] = mapped_column(sa.String(16), default="recorded")
    grade: Mapped[str | None] = mapped_column(sa.String(1))
    farmer_price_poisha: Mapped[int | None]  # locked when listed
    graded_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    parent_lot_id: Mapped[str | None] = mapped_column(ForeignKey("lots.id"))
    __table_args__ = (UniqueConstraint("hub_id", "client_lot_id", name="uq_lot_client"),
                      sa.CheckConstraint("weight_g > 0", name="ck_lot_weight"),
                      _in("state", LOT_STATES),
                      Index("ix_lot_pool", "crop_id", "grade", "state"),
                      Index("ix_lot_farmer", "farmer_id", "created_at"),  # farmer's lot list, newest first
                      Index("ix_lot_hub_state", "hub_id", "state"))  # hub agent's queue


class SellRequest(Base):
    """A farmer told the hub "I want to sell this". One row per farmer and crop; a second tap corrects the first.
    No state column: farmers.open_requests() treats it as done once the hub records a lot of that crop."""
    __tablename__ = "sell_requests"
    farmer_id: Mapped[str] = mapped_column(ForeignKey("farmers.id"), primary_key=True)
    crop_id: Mapped[str] = mapped_column(ForeignKey("crops.id"), primary_key=True)
    weight_g: Mapped[int]
    told_at: Mapped[datetime] = _ts()
    __table_args__ = (sa.CheckConstraint("weight_g > 0", name="ck_sell_weight"),)


class LotPhoto(Base):
    """The JPEG the hub agent took. Kept in the database: the server's disk is wiped on every deploy,
    so a photo stored there would vanish while its lot row stayed."""
    __tablename__ = "lot_photos"
    lot_id: Mapped[str] = mapped_column(ForeignKey("lots.id"), primary_key=True)
    data: Mapped[bytes] = mapped_column(sa.LargeBinary)  # Postgres bytea; at most 5 MB, see MAX_PHOTO in lots/router.py


class GradeResult(Base, Stamped):
    """One row per grading attempt; the latest row decides."""
    __tablename__ = "grade_results"
    id: Mapped[int] = mapped_column(primary_key=True)
    lot_id: Mapped[str] = mapped_column(ForeignKey("lots.id"), index=True)
    model_version: Mapped[str] = mapped_column(sa.String(40))
    grade: Mapped[str | None] = mapped_column(sa.String(1))
    confidence: Mapped[float | None]
    probabilities: Mapped[dict | None] = mapped_column(sa.JSON)
    crop_check: Mapped[dict | None] = mapped_column(sa.JSON)
    photo_quality: Mapped[dict | None] = mapped_column(sa.JSON)
    checks: Mapped[list | None] = mapped_column(sa.JSON)
    decided_by: Mapped[str] = mapped_column(sa.String(8), default="model")  # model | agent
    agent_grade: Mapped[str | None] = mapped_column(sa.String(1))
    reason: Mapped[str | None] = mapped_column(sa.String(200))


# ---- orders, delivery, money -------------------------------------------------
class Order(Base, Stamped):
    __tablename__ = "orders"
    id: Mapped[str] = mapped_column(sa.String(16), primary_key=True)  # ORD-2291
    buyer_id: Mapped[str] = mapped_column(ForeignKey("buyers.id"))
    crop_id: Mapped[str] = mapped_column(ForeignKey("crops.id"))
    grade: Mapped[str] = mapped_column(sa.String(1))
    weight_g: Mapped[int]
    buyer_price_poisha: Mapped[int]
    farmer_price_poisha: Mapped[int]
    delivery_fee_poisha: Mapped[int] = mapped_column(default=0)
    state: Mapped[str] = mapped_column(sa.String(12), default="placed")
    idempotency_key: Mapped[str] = mapped_column(sa.String(64))
    __table_args__ = (UniqueConstraint("buyer_id", "idempotency_key", name="uq_order_idem"),
                      sa.CheckConstraint("weight_g > 0", name="ck_order_weight"),
                      _in("state", ("placed", "scheduled", "in_transit", "delivered", "cancelled")),
                      Index("ix_order_buyer", "buyer_id", "created_at"))  # buyer's order list, newest first


class OrderAllocation(Base, Stamped):
    __tablename__ = "order_allocations"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), index=True)
    lot_id: Mapped[str] = mapped_column(ForeignKey("lots.id"), unique=True)  # a lot is in at most one order
    weight_g: Mapped[int]
    __table_args__ = (sa.CheckConstraint("weight_g > 0", name="ck_alloc_weight"),)


class DeliveryRun(Base, Stamped):
    __tablename__ = "delivery_runs"
    id: Mapped[str] = mapped_column(sa.String(16), primary_key=True)  # RUN-118
    van_capacity_g: Mapped[int] = mapped_column(default=1_000_000)
    state: Mapped[str] = mapped_column(sa.String(12), default="planned")
    planned_km: Mapped[float | None]
    baseline_km: Mapped[float | None]
    __table_args__ = (_in("state", ("planned", "loading", "on_the_way", "delivered")),)


class Stop(Base, Stamped):
    __tablename__ = "stops"
    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[str] = mapped_column(ForeignKey("delivery_runs.id"), index=True)
    seq: Mapped[int]
    kind: Mapped[str] = mapped_column(sa.String(6))  # pickup | drop
    hub_id: Mapped[str | None] = mapped_column(ForeignKey("hubs.id"))
    order_id: Mapped[str | None] = mapped_column(ForeignKey("orders.id"))
    lat: Mapped[float]
    lng: Mapped[float]
    planned_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    done_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    __table_args__ = (UniqueConstraint("run_id", "seq", name="uq_stop_seq"), _in("kind", ("pickup", "drop")),
                      Index("ix_stop_order", "order_id"))


class Payout(Base, Stamped):
    __tablename__ = "payouts"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), index=True)
    farmer_id: Mapped[str] = mapped_column(ForeignKey("farmers.id"))
    amount_poisha: Mapped[int]
    bkash_number: Mapped[str] = mapped_column(sa.String(16))
    idempotency_key: Mapped[str] = mapped_column(sa.String(80), unique=True)  # payout:{order}:{farmer}
    state: Mapped[str] = mapped_column(sa.String(16), default="pending")
    attempts: Mapped[int] = mapped_column(default=0)
    provider_ref: Mapped[str | None] = mapped_column(sa.String(80))
    last_error: Mapped[str | None] = mapped_column(sa.String(200))
    __table_args__ = (sa.CheckConstraint("amount_poisha > 0", name="ck_payout_amount"),
                      _in("state", ("pending", "sent", "succeeded", "failed", "needs_attention")),
                      Index("ix_payout_farmer", "farmer_id"))


class LedgerEntry(Base):
    """Append only. Entries of one txn_id sum to zero. Balances are computed, never stored."""
    __tablename__ = "ledger_entries"
    id: Mapped[int] = mapped_column(primary_key=True)
    txn_id: Mapped[str] = mapped_column(sa.String(40), index=True)
    account: Mapped[str] = mapped_column(sa.String(40))  # buyer:ID, farmer:ID, hub:ID, delivery, platform, bkash_clearing
    amount_poisha: Mapped[int]  # signed
    order_id: Mapped[str | None] = mapped_column(ForeignKey("orders.id"))
    payout_id: Mapped[int | None] = mapped_column(ForeignKey("payouts.id"))
    kind: Mapped[str] = mapped_column(sa.String(24))
    created_at: Mapped[datetime] = _ts()
    __table_args__ = (Index("ix_ledger_order", "order_id"), Index("ix_ledger_account", "account"))


class AuditLog(Base):
    """Append only; written in the same transaction as the change it records."""
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=sa.func.now())
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(sa.String(40))
    entity: Mapped[str] = mapped_column(sa.String(24))
    entity_id: Mapped[str] = mapped_column(sa.String(40))
    before: Mapped[dict | None] = mapped_column(sa.JSON)
    after: Mapped[dict | None] = mapped_column(sa.JSON)
    ip: Mapped[str | None] = mapped_column(sa.String(45))
