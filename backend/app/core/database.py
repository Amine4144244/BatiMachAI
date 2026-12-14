from collections.abc import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import get_settings

settings = get_settings()

def build_engine_kwargs(database_url: str) -> dict:
    """Build SQLAlchemy engine kwargs tuned for Neon pooled & direct PostgreSQL URLs."""
    if not database_url.startswith("postgresql"):
        return {"pool_pre_ping": True}
    connect_args: dict[str, object] = {"connect_timeout": 10}
    if "-pooler" in database_url:
        # PgBouncer transaction pooling rejects psycopg3 server-side prepared statements.
        connect_args["prepare_threshold"] = None
        # Neon already pools connections; a second, fixed-size QueuePool can
        # exhaust during concurrent requests and time out before SQL runs.
        return {
            "poolclass": NullPool,
            "pool_pre_ping": True,
            "connect_args": connect_args,
        }
    return {
        "pool_pre_ping": True,
        "pool_recycle": 300,
        "pool_size": 5,
        "max_overflow": 10,
        "pool_timeout": 30,
        "connect_args": connect_args,
    }


engine = create_engine(settings.database_url, **build_engine_kwargs(settings.database_url))
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    """Base class for SQLAlchemy ORM models."""


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_db_connection() -> tuple[bool, str | None]:
    """Run a lightweight query to verify PostgreSQL availability."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True, None
    except Exception as exc:
        return False, str(exc)
