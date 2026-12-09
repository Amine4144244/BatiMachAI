import os
from pathlib import Path

os.environ["ENVIRONMENT"] = "test"
os.environ["EMAIL_BACKEND"] = "console"
os.environ["LLM_API_KEY"] = ""
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://batimatch:batimatch@localhost:5432/batimatch",
)

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.database import engine, get_db
from app.core.rate_limit import rate_limiter
from app.main import app
from app.services.storage import LocalDiskStorage, get_storage_service


@pytest.fixture
def db_session():
    """Run each test inside a rolled-back PostgreSQL transaction."""
    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        outer_tx.rollback()
        connection.close()


@pytest.fixture
def client(db_session: Session, tmp_path: Path):
    rate_limiter.reset()
    storage = LocalDiskStorage(base_dir=tmp_path, max_bytes=1024 * 1024)

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_storage_service] = lambda: storage

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
