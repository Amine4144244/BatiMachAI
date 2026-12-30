"""Add negotiation note and revision_count to quotations.

Revision ID: c4d8e2f6a9b1
Revises: b7e4f1a8c3d2
Create Date: 2026-12-30 16:12:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c4d8e2f6a9b1"
down_revision: Union[str, Sequence[str], None] = "b7e4f1a8c3d2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "quotations",
        sa.Column("revision_count", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "quotations",
        sa.Column("buyer_negotiation_note", sa.Text(), nullable=True),
    )
    op.add_column(
        "quotations",
        sa.Column("buyer_negotiation_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("quotations", "buyer_negotiation_at")
    op.drop_column("quotations", "buyer_negotiation_note")
    op.drop_column("quotations", "revision_count")
