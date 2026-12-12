"""indexes on foreign keys and list/poll filters (Postgres does not index FKs itself)

Revision ID: 0004
Revises: 0003
"""
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

INDEXES = [
    ("ix_farmer_hub", "farmers", ["home_hub_id"]),
    ("ix_paikar_lookup", "paikar_quotes", ["hub_id", "crop_id", "date"]),
    ("ix_lot_farmer", "lots", ["farmer_id", "created_at"]),
    ("ix_lot_hub_state", "lots", ["hub_id", "state"]),
    ("ix_order_buyer", "orders", ["buyer_id", "created_at"]),
    ("ix_stop_order", "stops", ["order_id"]),
    ("ix_payout_farmer", "payouts", ["farmer_id"]),
    ("ix_ledger_order", "ledger_entries", ["order_id"]),
    ("ix_ledger_account", "ledger_entries", ["account"]),
]


def upgrade() -> None:
    for name, table, cols in INDEXES:
        op.create_index(name, table, cols)


def downgrade() -> None:
    for name, table, _ in reversed(INDEXES):
        op.drop_index(name, table_name=table)
