"""Durable approximate building model jobs and review."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "f0a61d32c985"
down_revision = "e9c43a06b820"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "supplier_building_models",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("supplier_id", sa.UUID(), sa.ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("generator_version", sa.String(32), nullable=False),
        sa.Column("spec", JSONB(), nullable=False),
        sa.Column("source_photos", JSONB(), nullable=False),
        sa.Column("source_consent_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("lease_token", sa.UUID(), nullable=True),
        sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("private_key", sa.String(500), nullable=True),
        sa.Column("public_key", sa.String(500), nullable=True),
        sa.Column("public_url", sa.String(500), nullable=True),
        sa.Column("error_code", sa.String(100), nullable=True),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column("reviewed_by_user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('queued', 'processing', 'needs_review', 'approved', 'rejected', 'failed', 'superseded', 'withdrawn')", name="ck_building_model_status"),
    )
    op.create_index("ix_supplier_building_models_supplier_id", "supplier_building_models", ["supplier_id"])
    op.create_index("ix_building_model_work", "supplier_building_models", ["status", "lease_expires_at", "created_at"])
    op.create_index("uq_building_model_active", "supplier_building_models", ["supplier_id"], unique=True,
                    postgresql_where=sa.text("status IN ('queued', 'processing', 'needs_review')"))
    op.create_index("uq_building_model_approved", "supplier_building_models", ["supplier_id"], unique=True,
                    postgresql_where=sa.text("status = 'approved'"))


def downgrade():
    op.drop_table("supplier_building_models")
