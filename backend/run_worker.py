from __future__ import annotations

import logging
import sys
from pathlib import Path

# Ensure the backend directory is on the path so `app` imports resolve.
sys.path.insert(0, str(Path(__file__).resolve().parent))

from redis import Redis
import rq

from app.core.config import get_settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
log = logging.getLogger("batimatch.worker")


def _ensure_redis_available(redis_url: str) -> Redis:
    """Create a Redis client and verify connectivity before starting the worker."""
    conn = Redis.from_url(redis_url, decode_responses=True)
    try:
        conn.ping()
    except Exception as exc:
        log.error(
            "Cannot connect to Redis at %s: %s\n"
            "  1) Install Redis (Windows: https://github.com/microsoftarchive/redis/releases, or use WSL/Docker)\n"
            "  2) Start the Redis server (redis-server.exe or docker run -p 6379:6379 redis)\n"
            "  3) Make sure REDIS_URL in .env points to it (default: redis://localhost:6379/0)\n"
            "  4) Run this script with the project venv: .venv\\Scripts\\python.exe run_worker.py",
            redis_url,
            exc,
        )
        sys.exit(1)
    return conn


def main() -> None:
    settings = get_settings()
    redis_url = settings.redis_url.strip()
    if not redis_url:
        log.error(
            "REDIS_URL is not set in .env; cannot start worker.\n"
            "  Add: REDIS_URL=redis://localhost:6379/0\n"
            "  Then start Redis and re-run.",
        )
        sys.exit(1)

    conn = _ensure_redis_available(redis_url)
    queue = rq.Queue("batimatch", connection=conn)

    worker = rq.Worker([queue], connection=conn)
    log.info("Starting RQ worker on queue 'batimatch' (redis=%s)", redis_url)
    worker.work()


if __name__ == "__main__":
    main()
