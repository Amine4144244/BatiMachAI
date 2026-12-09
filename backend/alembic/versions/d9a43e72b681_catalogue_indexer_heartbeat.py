"""Track catalogue indexing activity for search diagnostics."""

from alembic import op

revision = "d9a43e72b681"
down_revision = "c8f12b4d6a90"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        CREATE TABLE catalogue_indexer_heartbeat (
            id integer PRIMARY KEY CHECK (id = 1),
            checked_at timestamptz NOT NULL,
            last_error text
        )
    """)


def downgrade():
    op.drop_table("catalogue_indexer_heartbeat")
