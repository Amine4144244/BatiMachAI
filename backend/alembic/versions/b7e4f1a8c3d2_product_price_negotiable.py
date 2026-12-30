"""Add price_negotiable flag to products.

Revision ID: b7e4f1a8c3d2
Revises: a3b7c9d2e5f1
Create Date: 2026-12-30 14:40:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b7e4f1a8c3d2"
down_revision: Union[str, Sequence[str], None] = "a3b7c9d2e5f1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column(
            "price_negotiable",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
    )


def downgrade() -> None:
    op.drop_column("products", "price_negotiable")
