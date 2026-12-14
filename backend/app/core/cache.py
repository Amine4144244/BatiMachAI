"""Redis cache with graceful fallback when Redis is not configured.

Hot catalogue reads (categories, public meta, search results) are cached here
to reduce PostgreSQL pressure under load. When REDIS_URL is empty or Redis is
unreachable, all operations are no-ops and callers proceed to the database.
"""

from __future__ import annotations

import json
import logging
from typing import Any, Optional

import redis

log = logging.getLogger("batimatch.cache")

_redis_client: Optional[redis.Redis] = None


def init_cache(redis_url: str = "") -> None:
    """Initialize the Redis cache client. No-op if redis_url is empty."""
    global _redis_client
    if not redis_url.strip():
        _redis_client = None
        return
    try:
        _redis_client = redis.from_url(redis_url, decode_responses=True)
        _redis_client.ping()
        log.info("Redis cache connected at %s", redis_url)
    except Exception as exc:
        log.warning("Redis cache unavailable (%s); cache disabled", exc)
        _redis_client = None


def _is_available() -> bool:
    return _redis_client is not None


def get(key: str) -> Optional[Any]:
    """Get a cached value, deserialized from JSON. Returns None on miss or if cache disabled."""
    if not _is_available():
        return None
    try:
        raw = _redis_client.get(key)
        if raw is None:
            return None
        return json.loads(raw)
    except Exception as exc:
        log.warning("Cache get failed for %s: %s", key, exc)
        return None


def set(key: str, value: Any, ttl: int = 300) -> None:
    """Store a value serialized to JSON with TTL in seconds. No-op if cache disabled."""
    if not _is_available():
        return
    try:
        _redis_client.setex(key, ttl, json.dumps(value, ensure_ascii=False, default=str))
    except Exception as exc:
        log.warning("Cache set failed for %s: %s", key, exc)


def delete(key: str) -> None:
    """Delete a cached key. No-op if cache disabled."""
    if not _is_available():
        return
    try:
        _redis_client.delete(key)
    except Exception as exc:
        log.warning("Cache delete failed for %s: %s", key, exc)
