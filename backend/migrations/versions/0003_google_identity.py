"""link Google identities to users

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-28
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("google_sub", sa.String(length=255), nullable=True))
    op.create_index("uq_users_google_sub", "users", ["google_sub"], unique=True)


def downgrade() -> None:
    op.drop_index("uq_users_google_sub", table_name="users")
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("google_sub")
