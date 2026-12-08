"""Add admin-managed category images; keep legacy product media references."""
from alembic import op
import sqlalchemy as sa

revision = "b2e35a8c0d14"
down_revision = "a1d24f7b9c03"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("categories", sa.Column("image_file_id", sa.UUID(), nullable=True))
    op.create_foreign_key("fk_categories_image_file_id", "categories", "media_files",
                          ["image_file_id"], ["id"], ondelete="SET NULL")


def downgrade():
    op.drop_constraint("fk_categories_image_file_id", "categories", type_="foreignkey")
    op.drop_column("categories", "image_file_id")
