"""Store supplier-confirmed locations and publication consent."""
from alembic import op
import sqlalchemy as sa

revision = "c7a91e42d680"
down_revision = "b4c9e2a1f830"
branch_labels = None
depends_on = None


def upgrade():
    for column in (
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("location_precision", sa.String(16), nullable=True),
        sa.Column("location_label", sa.String(150), nullable=True),
        sa.Column("location_consent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("location_withdrawn_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("location_review_status", sa.String(16), server_default="unsubmitted", nullable=False),
    ):
        op.add_column("suppliers", column)
    op.create_check_constraint("ck_supplier_latitude", "suppliers", "latitude BETWEEN -90 AND 90")
    op.create_check_constraint("ck_supplier_longitude", "suppliers", "longitude BETWEEN -180 AND 180")
    op.create_check_constraint("ck_supplier_location_precision", "suppliers", "location_precision IS NULL OR location_precision IN ('exact', 'approximate')")
    op.create_check_constraint("ck_supplier_location_review", "suppliers", "location_review_status IN ('unsubmitted', 'pending', 'approved', 'rejected', 'withdrawn')")
    op.create_check_constraint("ck_supplier_location_complete", "suppliers", "(latitude IS NULL AND longitude IS NULL AND location_consent_at IS NULL AND location_precision IS NULL AND location_label IS NULL AND location_review_status IN ('unsubmitted', 'withdrawn')) OR (latitude IS NOT NULL AND longitude IS NOT NULL AND location_consent_at IS NOT NULL AND location_precision IS NOT NULL AND location_label IS NOT NULL AND location_review_status IN ('pending', 'approved', 'rejected'))")


def downgrade():
    for name in ("complete", "review", "precision"):
        op.drop_constraint(f"ck_supplier_location_{name}", "suppliers", type_="check")
    for name in ("latitude", "longitude"):
        op.drop_constraint(f"ck_supplier_{name}", "suppliers", type_="check")
    for name in ("latitude", "longitude", "location_precision", "location_label", "location_consent_at", "location_withdrawn_at", "location_review_status"):
        op.drop_column("suppliers", name)
