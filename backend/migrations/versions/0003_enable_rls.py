"""enable row level security

Supabase exposes every public table through its Data API (anon key). RLS on with no policy
denies that path; the backend connects as the table owner, which bypasses RLS, so it is unaffected.
Tables added by later migrations need their own ENABLE ROW LEVEL SECURITY.

Revision ID: 0003
Revises: 0002
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '0003'
down_revision: Union[str, None] = '0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _set_rls(enable: bool) -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":  # SQLite (tests) has no RLS
        return
    for t in sa.inspect(bind).get_table_names(schema="public"):
        op.execute(f'ALTER TABLE public."{t}" {"ENABLE" if enable else "DISABLE"} ROW LEVEL SECURITY')


def upgrade() -> None:
    _set_rls(True)


def downgrade() -> None:
    _set_rls(False)
