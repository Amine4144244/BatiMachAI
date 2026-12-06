"""Index approved, consented supplier map locations."""
from alembic import op
import sqlalchemy as sa

revision = "d8b32f95a710"
down_revision = "c7a91e42d680"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index("ix_suppliers_map_location", "suppliers", ["latitude", "longitude"], postgresql_where=sa.text("is_active = true AND verification_status = 'verified' AND location_review_status = 'approved' AND location_consent_at IS NOT NULL AND location_withdrawn_at IS NULL"))


def downgrade():
    op.drop_index("ix_suppliers_map_location", table_name="suppliers")
