"""Run the durable building-model worker: python -m app.workers.building_models."""

import logging
import time

from app.core.database import SessionLocal
from app.services.building_model_jobs import process_one
from app.services.storage import get_storage_service

logging.basicConfig(level=logging.INFO)
log = logging.getLogger(__name__)


def main() -> None:
    storage = get_storage_service()
    while True:
        try:
            with SessionLocal() as db:
                if process_one(db, storage):
                    continue
        except Exception:
            log.exception("Building model worker iteration failed")
        time.sleep(5)


if __name__ == "__main__":
    main()
