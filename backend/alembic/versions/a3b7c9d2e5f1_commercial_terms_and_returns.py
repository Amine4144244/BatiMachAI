"""Add supplier commercial_terms, quotation snapshot, and return_requests table.

Revision ID: a3b7c9d2e5f1
Revises: f4d9e2c1b7a3
Create Date: 2026-12-23 18:20:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "a3b7c9d2e5f1"
down_revision: Union[str, Sequence[str], None] = "f4d9e2c1b7a3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "suppliers",
        sa.Column(
            "commercial_terms",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
    )
    op.add_column(
        "quotations",
        sa.Column(
            "commercial_terms_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.create_table(
        "return_requests",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("reference", sa.String(length=40), nullable=False),
        sa.Column("quotation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("rfq_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("buyer_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("supplier_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("quotation_item_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("product_name", sa.String(length=220), nullable=False),
        sa.Column("quantity_affected", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("unit", sa.String(length=50), nullable=True),
        sa.Column("reason", sa.String(length=40), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column(
            "status",
            sa.String(length=24),
            nullable=False,
            server_default="reported",
        ),
        sa.Column("supplier_response", sa.Text(), nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "reason IN ('non_conforming', 'damaged_delivery', 'missing_quantity', 'wrong_reference', 'unopened_surplus', 'other')",
            name="ck_return_request_reason",
        ),
        sa.CheckConstraint(
            "status IN ('reported', 'under_review', 'accepted', 'rejected', 'resolved')",
            name="ck_return_request_status",
        ),
        sa.ForeignKeyConstraint(["quotation_id"], ["quotations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["rfq_id"], ["rfqs.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["buyer_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["supplier_id"], ["suppliers.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["quotation_item_id"], ["quotation_items.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("reference"),
    )
    op.create_index("ix_return_requests_reference", "return_requests", ["reference"], unique=True)
    op.create_index("ix_return_requests_quotation_id", "return_requests", ["quotation_id"])
    op.create_index("ix_return_requests_rfq_id", "return_requests", ["rfq_id"])
    op.create_index("ix_return_requests_buyer_user_id", "return_requests", ["buyer_user_id"])
    op.create_index("ix_return_requests_supplier_id", "return_requests", ["supplier_id"])
    op.create_index("ix_return_requests_status", "return_requests", ["status"])


def downgrade() -> None:
    op.drop_index("ix_return_requests_status", table_name="return_requests")
    op.drop_index("ix_return_requests_supplier_id", table_name="return_requests")
    op.drop_index("ix_return_requests_buyer_user_id", table_name="return_requests")
    op.drop_index("ix_return_requests_rfq_id", table_name="return_requests")
    op.drop_index("ix_return_requests_quotation_id", table_name="return_requests")
    op.drop_index("ix_return_requests_reference", table_name="return_requests")
    op.drop_table("return_requests")
    op.drop_column("quotations", "commercial_terms_snapshot")
    op.drop_column("suppliers", "commercial_terms")
