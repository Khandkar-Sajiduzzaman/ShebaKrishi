"""sell requests: a farmer tells the hub they want to sell, with row level security on (see 0003)

Revision ID: 0006
Revises: 0005
"""
import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "sell_requests",
        sa.Column("farmer_id", sa.String(16), sa.ForeignKey("farmers.id"), primary_key=True),
        sa.Column("crop_id", sa.String(16), sa.ForeignKey("crops.id"), primary_key=True),
        sa.Column("weight_g", sa.Integer(), nullable=False),
        sa.Column("told_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("weight_g > 0", name="ck_sell_weight"),
    )
    if op.get_bind().dialect.name == "postgresql":
        op.execute('ALTER TABLE public."sell_requests" ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    op.drop_table("sell_requests")
