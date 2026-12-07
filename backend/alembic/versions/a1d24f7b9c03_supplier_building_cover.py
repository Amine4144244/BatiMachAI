"""Add a separate public building cover image for supplier information."""

from alembic import op
import sqlalchemy as sa

revision = "a1d24f7b9c03"
down_revision = "f0a61d32c985"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("suppliers", sa.Column("building_image_file_id", sa.UUID(), nullable=True))
    op.create_foreign_key("fk_suppliers_building_image_file_id", "suppliers", "media_files",
                          ["building_image_file_id"], ["id"], ondelete="SET NULL")


def downgrade():
    op.drop_constraint("fk_suppliers_building_image_file_id", "suppliers", type_="foreignkey")
    op.drop_column("suppliers", "building_image_file_id")
