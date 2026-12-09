"""Keep product vectors current without delaying supplier catalogue edits."""

import logging
import time

from sqlalchemy import text

from app.agent.catalogue_search import index_catalogue_batch
from app.core.database import SessionLocal

logging.basicConfig(level=logging.INFO)
log = logging.getLogger(__name__)


def record_heartbeat(error: str | None = None) -> None:
    with SessionLocal() as db:
        db.execute(text("""
            INSERT INTO catalogue_indexer_heartbeat (id, checked_at, last_error)
            VALUES (1, now(), :error)
            ON CONFLICT (id) DO UPDATE SET checked_at = now(), last_error = EXCLUDED.last_error
        """), {"error": error})
        db.commit()


def main():
    while True:
        count = 0
        try:
            with SessionLocal() as db:
                count = index_catalogue_batch(db)
            record_heartbeat()
            if count:
                log.info("Indexed %s catalogue products", count)
        except Exception:
            log.exception("Catalogue indexing failed; retrying")
            try:
                record_heartbeat("Indexation indisponible")
            except Exception:
                log.exception("Catalogue indexer heartbeat unavailable")
        time.sleep(10 if count else 30)


if __name__ == "__main__":
    main()
