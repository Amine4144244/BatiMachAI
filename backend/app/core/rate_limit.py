import threading
import time
from collections import defaultdict, deque
from typing import Optional

import redis
from fastapi import HTTPException, Request, status

from app.core.config import get_settings


class SlidingWindowRateLimiter:
    """Simple in-memory sliding-window rate limiter keyed by client IP and bucket."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            dq = self._hits[key]
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Trop de requêtes. Veuillez patienter quelques instants.",
                )
            dq.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


class RedisSlidingWindowRateLimiter:
    """Redis-backed sliding-window rate limiter shared across API instances.

    Uses a sorted set per bucket key (score = timestamp). All mutations are atomic
    inside a Redis pipeline so concurrent requests from the same IP are counted
    correctly even behind multiple API instances.
    """

    def __init__(self, redis_client: redis.Redis) -> None:
        self._r = redis_client

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        now = time.time()
        cutoff = now - window_seconds
        pipe = self._r.pipeline()
        pipe.zremrangebyscore(key, 0, cutoff)          # drop entries outside window
        pipe.zcard(key)                                 # count remaining entries
        pipe.zadd(key, {str(now): now})                 # add current request timestamp
        pipe.expireat(key, int(now + window_seconds))   # auto-expire old buckets
        results = pipe.execute()
        count = results[1]                              # ZCARD result
        if count >= max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Trop de requêtes. Veuillez patienter quelques instants.",
            )

    def reset(self) -> None:
        # Redis keys carry TTLs and expire naturally; no global reset needed.
        pass


# ---------------------------------------------------------------------------
# Backend selection
# ---------------------------------------------------------------------------

_redis_client: Optional[redis.Redis] = None


def _get_redis_client() -> Optional[redis.Redis]:
    """Lazily create a Redis client when REDIS_URL is configured."""
    global _redis_client
    if _redis_client is not None:
        return _redis_client
    settings = get_settings()
    if not settings.redis_url.strip():
        return None
    try:
        _redis_client = redis.from_url(settings.redis_url, decode_responses=True)
        # Verify connectivity without blocking the app on cold start.
        _redis_client.ping()
    except Exception:
        _redis_client = None
    return _redis_client


# In-memory singleton (fallback / single-instance).
rate_limiter = SlidingWindowRateLimiter()


def enforce_rate_limit(bucket: str, max_requests: int, window_seconds: int):
    def dependency(request: Request) -> None:
        settings = get_settings()
        if not settings.rate_limit_enabled:
            return
        client_ip = request.client.host if request.client else "unknown"
        key = f"{bucket}:{client_ip}"

        redis_client = _get_redis_client()
        if redis_client is not None:
            try:
                limiter = RedisSlidingWindowRateLimiter(redis_client)
                limiter.check(key, max_requests, window_seconds)
                return
            except HTTPException:
                raise
            except Exception:
                # Fall back to in-memory limiter on any Redis failure.
                pass

        rate_limiter.check(key, max_requests, window_seconds)

    return dependency
