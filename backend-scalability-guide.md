# BatiMatch AI — Backend Scalability Implementation Guide

**Purpose:** Step-by-step guide to make the API handle many concurrent users (chat + RFQ + catalogue browsing + 3D model generation) without stalling or dropping connections.

**Prerequisites:** Local PostgreSQL running, virtual environment activated, `.env` with production-ready secrets (JWT_SECRET ≥ 32 chars, LLM_API_KEY set).

---

## Step 1 — Make the AI agent async (biggest user-facing bottleneck)

**Why:** `orchestrator.py:337-511` uses a *synchronous* OpenAI client inside an async FastAPI generator. One slow LLM call blocks the entire event loop, meaning 10 concurrent chat users stall all other API requests.

**What to change:**

1. Open `backend/app/agent/orchestrator.py`.
2. Import `AsyncOpenAI` at the top:

   ```python
   from openai import AsyncOpenAI, APIStatusError
   ```

3. Replace `_create_chat_completion` (lines 87-99) with an async version:

   ```python
   async def _create_chat_completion_async(client: AsyncOpenAI, model: str, *, stream: bool, **kwargs: Any) -> tuple:
       """Non-blocking version for FastAPI async endpoints."""
       settings = get_settings()
       fast_kwargs = (
           {"extra_body": {"chat_template_kwargs": {"enable_thinking": False}}}
           if model == settings.llm_fast_model
           else {}
       )
       try:
           return await client.chat.completions.create(model=model, stream=stream, **fast_kwargs, **kwargs), model
       except APIStatusError as exc:
           if model != settings.llm_fast_model or exc.status_code not in (400, 404, 410, 422):
               raise
           # fallback log (same as sync version)
           import logging; log = logging.getLogger(__name__); log.warning("Fast chat model unavailable (%s); using primary model", exc.status_code)
           # fall through to primary model call below
       # primary model call
       return await client.chat.completions.create(model=settings.llm_model, stream=stream, **kwargs), settings.llm_model
   ```

4. Update `run_agent_turn` (line 302+) to use the async path:

   - Change `client = llm_client or get_llm_client()` to create an `AsyncOpenAI` instance.
   - Change the `_create_chat_completion` call (line 339-346) to `await _create_chat_completion_async(client, model, ...)`.
   - The rest of the tool-calling loop stays the same since `messages.append(...)` and SSE yields are already async.

5. Update `get_llm_client()` (line 294-299) to return an `AsyncOpenAI` when `stream=True` is expected, or keep a sync client for backward-compatible one-off calls.

**Verify:** Run `python -c "from backend.app.agent.orchestrator import run_agent_turn"` — no import errors. Then test with `curl -N http://localhost:8000/api/chat` under concurrent load (use `hey` or `k6`).

---

## Step 2 — Replace in-memory rate limiter with Redis

**Why:** `rate_limit.py:9-35` is a module-level `defaultdict(deque)` + `threading.Lock()`. Two API instances behind a load balancer each track hits independently, so a user can double their rate limit. Also resets on every deploy.

**What to change:**

1. Install redis: `pip install redis`.
2. Create `backend/app/core/rate_limit_redis.py`:

   ```python
   import time
   from collections import deque
   import redis

   _r = redis.Redis(host="redis://localhost:6379", decode_responses=True)

   class RedisSlidingWindowLimiter:
       def __init__(self, redis_client) -> None:
           self._r = redis_client
           self._lock = None  # Redis is single-threaded per key; we use SETNX for atomicity

       def check(self, key: str, max_requests: int, window_seconds: int) -> bool:
           """Return True if allowed, False if rate-limited."""
           now = time.time()
           cutoff = now - window_seconds
           pipe = self._r.pipeline()
           # Remove old entries
           pipe.zremrangebyscore(key, 0, cutoff)
           # Count current entries
           pipe.zcard(key)
           # Add current timestamp
           pipe.zadd(key, {str(now): now})
           # Set expiry
           pipe.expireat(key, int(now + window_seconds))
           results = pipe.execute()
           count = results[1]
           return count < max_requests

       def reset(self) -> None:
           # No-op: Redis keys have TTLs; they expire naturally
           pass
   ```

3. Modify `backend/app/core/rate_limit.py` to use Redis as a fallback / replacement:

   - At the top, add: `import redis; from .rate_limit_redis import RedisSlidingWindowLimiter`
   - Replace the `SlidingWindowRateLimiter` class with a wrapper that checks Redis first, then falls back to in-memory for single-instance deployments.
   - Update `enforce_rate_limit` dependency to instantiate the Redis limiter when `settings.rate_limit_redis_url` is set.

4. Add to `.env` (production only):

   ```
   RATE_LIMIT_REDIS_URL=redis://localhost:6379/0
   ```

5. When `RATE_LIMIT_REDIS_URL` is set, the dependency uses Redis; otherwise it falls back to the original in-memory limiter so existing deployments don't break.

**Verify:** Start Redis (`redis-server`), set `RATE_LIMIT_REDIS_URL` in `.env`, `pytest -v backend/tests/test_rate_limit.py` if tests exist, or manually hit `/api/auth/register` 20+ times in 60s and confirm you get 429 after the limit.

---

## Step 3 — Tune DB connection pool (or rely on Neon PgBouncer)

**Why:** `database.py:21-27` has `"pool_size": 5, "max_overflow": 10` — only 15 concurrent connections. Under chat + RFQ browsing, connections exhaust quickly.

**What to change:**

1. If using **Neon (serverless PostgreSQL)** with PgBouncer transaction pooling (the common case):
   - Keep `NullPool` for the Alembic engine (already done at `database.py:15-20`).
   - Keep the app engine's `pool_size=5` if you have < 50 concurrent requests, OR increase to `pool_size=20, max_overflow=30` for higher traffic.
   - Ensure `connect_args["prepare_threshold"] = None` is set when the URL contains `-pooler` (already handled).

2. If using **self-hosted PostgreSQL** (local Docker):
   - Increase pool: in `database.py`, change line 21-27 to:

     ```python
     return {
         "pool_pre_ping": True,
         "pool_recycle": 300,
         "pool_size": 20,        # was 5
         "max_overflow": 50,     # was 10
         "connect_args": connect_args,
     }
     ```

   - Add `pool_timeout=30` to give requests more time to wait for a connection instead of immediate 503.

3. Add connection health monitoring: in `core/database.py`, expose a `get_engine()` function so middleware can log pool stats.

**Verify:** `python -c "from sqlalchemy import create_engine; e = create_engine('postgresql+psycopg://user:pass@localhost:5432/db', pool_size=20, max_overflow=50); print(e.pool.status())"` — should show `pool.status() == 'pooling'`.

---

## Step 4 — Add Redis cache for hot catalogue reads

**Why:** Every public page (`/api/public/categories`, `/api/public/suppliers`, `/api/public/meta`) hits PostgreSQL for what is essentially static or slowly-changing data. Cache reduces DB load and improves TTI.

**What to change:**

1. Install redis client: `pip install redis`.
2. Create `backend/app/core/cache.py`:

   ```python
   import redis
   from functools import lru_cache
   from typing import Optional

   _r: Optional[redis.Redis] = None

   def init_cache(redis_url: str = "") -> None:
       global _r
       if redis_url:
           _r = redis.from_url(redis_url, decode_responses=True)
       else:
           _r = None

   def get(key: str) -> Optional[str]:
       if _r is None:
           return None
       return _r.get(key)

   def set(key: str, value: str, ttl: int = 300) -> None:
       if _r is None:
           return
       _r.setex(key, ttl, value)

   def delete(key: str) -> None:
       if _r is None:
           return
       _r.delete(key)
   ```

3. Wire it in `config.py`'s `get_settings()` (or a startup event in `main.py`):

   ```python
   from .cache import init_cache
   init_cache(settings.redis_url)  # add REDIS_URL to .env
   ```

4. Cache the most-read queries:
   - `public.py:list_categories` — cache category list with product counts (TTL 300s).
   - `public.py:meta` — cache city/region/type lists (TTL 600s).
   - `agent/tools.py:search_suppliers_tool` — cache query→results for repeated similar queries (TTL 60s).

   Example for `list_categories`:

   ```python
   from .cache import get, set

   @router.get("/categories", response_model=list[CategoryPublic])
   def list_categories(db: Session = Depends(get_db)):
       cache_key = "categories:list"
       cached = get(cache_key)
       if cached:
           return [CategoryPublic.model_validate(c) for c in cached]  # need deserialization
       # ... existing query logic ...
       # after building response items:
       # set(cache_key, [item.model_dump() for item in items], ttl=300)
   ```

   **Note:** Pydantic model serialization for Redis storage requires `model_dump()` / `model_validate()`. Keep it simple: cache raw dicts or just the SQL results converted to dicts.

**Verify:** Start Redis, set `REDIS_URL=redis://localhost:6379/0` in `.env`, restart Uvicorn. First request to `/api/public/categories` hits DB; second request hits Redis (check Redis `INFO` command or add a print in `cache.set` to confirm).

---

## Step 5 — Add a distributed task queue for 3D model generation + email

**Why:** `building_model_jobs.py:77-141` has `process_one()` but nothing calls it in a loop. Email sending (`email.py`) is sync and blocks. For "many users" you need a worker process that doesn't hold HTTP request slots.

**What to change (minimal viable setup):**

1. Install `rq` (Redis-backed queue): `pip install rq`.
2. Ensure Redis is running (same instance as rate limiter / cache).
3. Create `backend/app/jobs.py` with two tasks:

   ```python
   import rq
   from redis import Redis
   from app.services.email import get_email_service, EmailService
   from app.services.building_model_generator import build_glb
   from app.core.config import get_settings

   redis_conn = Redis.from_url(get_settings().redis_url or "redis://localhost:6379/0")
   queue = rq.Queue(connection=redis_conn)

   def enqueue_model_generation(supplier_id: str, spec: dict) -> rq.job.Job:
       """Schedule the 3D model build as a background job."""
       from app.services.storage import get_storage_service
       storage = get_storage_service()
       job = queue.enqueue_call(
           func=build_glb,
           args=(spec,),
           job_id=f"model_{supplier_id}_{int(time.time())}",
           timeout=300,  # 5 min max
       )
       return job

   def enqueue_verification_email(user_email: str, otp: str, full_name: str) -> rq.job.Job:
       """Send OTP email from the worker, not the HTTP request."""
       svc: EmailService = get_email_service()
       job = queue.enqueue_call(
           func=svc.send_verification_otp,
           args=(user_email, full_name, otp),
           timeout=60,
       )
       return job
   ```

4. Create a simple worker script `run_worker.py` at repo root:

   ```python
   import rq
   from redis import Redis
   from app.jobs import queue

   if __name__ == "__main__":
       worker = rq.Worker([queue.name], connection=Redis.from_url("redis://localhost:6379/0"))
       worker.work()
   ```

5. Update `email.py` to use the queued sender when `email_backend="resend"` or `"smtp"` (the console backend is fine synchronously since it's just printing).

   In `email.py`'s `issue_email_verification_otp` (or wherever OTP is sent), replace the direct `email_service.send_verification_otp(**send_kwargs)` with:

   ```python
   from app.jobs import enqueue_verification_email
   enqueue_verification_email(send_kwargs["to_email"], full_name, code)
   ```

   The actual send happens in the RQ worker, freeing the HTTP request thread.

6. Ensure the worker starts on deployment (systemd service, Docker Compose `depends_on + command`, or a cron `@reboot`).

**Verify:** Start Redis + worker (`python run_worker.py`). Submit a supplier location change that triggers a 3D model re-generation. Check the worker logs show `build_glb` completing, and the supplier profile eventually shows the new model URL. Submit a chat registration request and verify the OTP email arrives (even though the HTTP response returns before the email is sent).

---

## Step 6 — Horizontal scaling checklist

After steps 1–5, you can run 2+ API instances behind a load balancer:

| Item | What to verify |
|------|----------------|
| **Stateless API** | JWT tokens don't embed DB-dependent data; refresh cookies work across instances |
| **Redis shared** | All instances point to the same Redis URL; rate limits, cache, and queue are consistent |
| **PostgreSQL** | Connection pool per instance is adequate (or Neon PgBouncer handles it); no local-filesystem uploads (use R2) |
| **Object storage** | `storage_backend=r2` in production `.env`; local uploads directory not shared between instances |
| **Database migrations** | `alembic upgrade head` run once per deployment; migration order consistent across instances |
| **Health checks** | `/api/health` returns `200` with `"database":"connected"`; liveness/readiness probes for K8s |

---

## Troubleshooting common post-scaling issues

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `429 Too Many Requests` but you haven't hit the limit | Rate limiter keyed by IP only; multiple users behind same NAT IP | Add `X-Forwarded-For` awareness, or include user ID in rate-limit key |
| Chat stalls / `503 Database temporarily unavailable` | DB connection pool exhausted + LLM call blocking event loop | Step 1 (async LLM) + Step 3 (increase pool) + ensure Neon PgBouncer `pool_mode=transaction` |
| 3D model never completes | `process_one()` never called, or worker can't acquire `SKIP LOCKED` row | Ensure a worker process runs `python run_worker.py` continuously; check lease expiration (120s) |
| Redis cache not hit | Cache init not called, or `REDIS_URL` missing from `.env` | Add `REDIS_URL` to `.env` and ensure `init_cache()` runs on app startup |
| OTP email never arrives (production) | Sync email send blocks request, or SMTP credentials wrong | Step 5: queue email in RQ; verify SMTP vars in `.env`; test with console backend first |

---

## Recap: Implementation order (recommended)

1. **Step 1** — Async LLM client (immediate user-facing impact)
2. **Step 2** — Redis rate limiter (prevents limit bypass across instances)
3. **Step 3** — DB pool tuning (prevents 503s under load)
4. **Step 4** — Redis cache (reduces DB pressure on public pages)
5. **Step 5** — RQ worker for models + email (keeps HTTP thread free)
6. **Step 6** — Horizontal scaling verification (run 2+ API instances behind a load balancer)

Each step builds on the previous ones. You can stop after any step and the system will still work — it just won't scale as far.

**Next after this guide:** I can help implement any one step, review your `.env` / Redis config, or write the RQ worker + unit tests for the rate limiter. Just say which step you want to tackle first.