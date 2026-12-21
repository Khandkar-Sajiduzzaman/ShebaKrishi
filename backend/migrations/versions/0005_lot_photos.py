"""lot photos in the database, with row level security on (see 0003)

Revision ID: 0005
Revises: 0004
"""
import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "lot_photos",
        sa.Column("lot_id", sa.String(16), sa.ForeignKey("lots.id"), primary_key=True),
        sa.Column("data", sa.LargeBinary(), nullable=False),
    )
    if op.get_bind().dialect.name == "postgresql":
        op.execute('ALTER TABLE public."lot_photos" ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    op.drop_table("lot_photos")
