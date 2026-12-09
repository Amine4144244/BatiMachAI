"""Keep product vectors current without delaying supplier catalogue edits."""

import logging
import time

from app.agent.catalogue_search import index_catalogue_batch
from app.core.database import SessionLocal

logging.basicConfig(level=logging.INFO)
log = logging.getLogger(__name__)


def main():
    while True:
        count = 0
        try:
            with SessionLocal() as db:
                count = index_catalogue_batch(db)
            if count:
                log.info("Indexed %s catalogue products", count)
        except Exception:
            log.exception("Catalogue indexing failed; retrying")
        time.sleep(10 if count else 30)


if __name__ == "__main__":
    main()
