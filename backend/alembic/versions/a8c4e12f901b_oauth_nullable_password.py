"""oauth_nullable_password

Revision ID: a8c4e12f901b
Revises: 164b710bff5b
Create Date: 2026-11-30 10:50:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "a8c4e12f901b"
down_revision: Union[str, Sequence[str], None] = "164b710bff5b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column("users", "password_hash", existing_type=sa.String(length=255), nullable=True)
    op.add_column(
        "users",
        sa.Column("auth_provider", sa.String(length=32), server_default="local", nullable=False),
    )
    op.add_column(
        "users",
        sa.Column("external_auth_id", sa.String(length=255), nullable=True),
    )
    op.create_index(op.f("ix_users_external_auth_id"), "users", ["external_auth_id"], unique=True)


def downgrade() -> None:
    op.drop_index(op.f("ix_users_external_auth_id"), table_name="users")
    op.drop_column("users", "external_auth_id")
    op.drop_column("users", "auth_provider")
    op.alter_column("users", "password_hash", existing_type=sa.String(length=255), nullable=False)
