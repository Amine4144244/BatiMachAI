"""Private supplier building photo collection."""
from alembic import op
import sqlalchemy as sa

revision = "e9c43a06b820"
down_revision = "d8b32f95a710"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("suppliers", sa.Column("building_photo_consent_at", sa.DateTime(timezone=True), nullable=True))
    op.create_table(
        "supplier_building_photos",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("supplier_id", sa.UUID(), sa.ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("media_file_id", sa.UUID(), sa.ForeignKey("media_files.id", ondelete="RESTRICT"), nullable=False, unique=True),
        sa.Column("view", sa.String(16), nullable=False),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("supplier_id", "view", name="uq_building_photo_view"),
        sa.UniqueConstraint("supplier_id", "content_hash", name="uq_building_photo_content"),
        sa.CheckConstraint("view IN ('front', 'left', 'right', 'rear', 'angle_left', 'angle_right')", name="ck_building_photo_view"),
    )
    op.create_index("ix_supplier_building_photos_supplier_id", "supplier_building_photos", ["supplier_id"])


def downgrade():
    op.drop_table("supplier_building_photos")
    op.drop_column("suppliers", "building_photo_consent_at")
