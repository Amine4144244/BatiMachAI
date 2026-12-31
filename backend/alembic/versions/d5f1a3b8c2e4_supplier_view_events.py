"""Add supplier_view_events table for real profile and product view analytics.

Revision ID: d5f1a3b8c2e4
Revises: c4d8e2f6a9b1
Create Date: 2026-12-31 12:20:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "d5f1a3b8c2e4"
down_revision: Union[str, Sequence[str], None] = "c4d8e2f6a9b1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "supplier_view_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("supplier_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("event_type", sa.String(length=24), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "event_type IN ('profile_view', 'product_view')",
            name="ck_supplier_view_event_type",
        ),
        sa.ForeignKeyConstraint(["supplier_id"], ["suppliers.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_supplier_view_events_supplier_id", "supplier_view_events", ["supplier_id"])
    op.create_index("ix_supplier_view_events_product_id", "supplier_view_events", ["product_id"])
    op.create_index("ix_supplier_view_events_event_type", "supplier_view_events", ["event_type"])
    op.create_index("ix_supplier_view_events_created_at", "supplier_view_events", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_supplier_view_events_created_at", table_name="supplier_view_events")
    op.drop_index("ix_supplier_view_events_event_type", table_name="supplier_view_events")
    op.drop_index("ix_supplier_view_events_product_id", table_name="supplier_view_events")
    op.drop_index("ix_supplier_view_events_supplier_id", table_name="supplier_view_events")
    op.drop_table("supplier_view_events")
