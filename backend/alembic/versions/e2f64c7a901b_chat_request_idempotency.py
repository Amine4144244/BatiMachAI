"""Link user and assistant messages to one client request."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision = "e2f64c7a901b"
down_revision = "d9a43e72b681"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("messages", sa.Column("request_id", UUID(as_uuid=True), nullable=True))
    op.execute("""
        CREATE UNIQUE INDEX uq_messages_user_request
        ON messages (conversation_id, request_id)
        WHERE role = 'user' AND request_id IS NOT NULL
    """)
    op.execute("""
        CREATE UNIQUE INDEX uq_messages_assistant_request
        ON messages (conversation_id, request_id)
        WHERE role = 'assistant' AND request_id IS NOT NULL
    """)


def downgrade():
    op.execute("DROP INDEX uq_messages_assistant_request")
    op.execute("DROP INDEX uq_messages_user_request")
    op.drop_column("messages", "request_id")
