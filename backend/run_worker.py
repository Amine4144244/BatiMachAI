"""RQ worker for BatiMatch background jobs.

Run with:  python run_worker.py

Requires REDIS_URL in .env and a running Redis server.
"""

import logging
import sys
from pathlib import Path

# Ensure the backend directory is on the path so `app` imports resolve.
sys.path.insert(0, str(Path(__file__).resolve().parent))

from redis import Redis
import rq

from app.core.config import get_settings
from app.jobs import _get_queue

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
log = logging.getLogger("batimatch.worker")


def main() -> None:
    settings = get_settings()
    redis_url = settings.redis_url.strip()
    if not redis_url:
        log.error("REDIS_URL is not set; cannot start worker.")
        sys.exit(1)

    conn = Redis.from_url(redis_url, decode_responses=True)
    queue = rq.Queue("batimatch", connection=conn)

    worker = rq.Worker([queue], connection=conn)
    log.info("Starting RQ worker on queue 'batimatch' (redis=%s)", redis_url)
    worker.work()


if __name__ == "__main__":
    main()
