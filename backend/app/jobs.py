"""Redis-backed task queue for background jobs (email, 3D model generation).

Requires REDIS_URL in .env and a running Redis server. Jobs are processed by
`python run_worker.py` (see run_worker.py).
"""

from __future__ import annotations

import logging
from typing import Any

import rq
from redis import Redis

from app.core.config import get_settings
from app.services.email import get_email_service
from app.services.building_model_generator import build_glb
from app.services.storage import get_storage_service

log = logging.getLogger("batimatch.jobs")

_redis_conn: Redis | None = None
_queue: rq.Queue | None = None


def _get_queue() -> rq.Queue:
    """Get (or create) the RQ queue bound to settings.redis_url."""
    global _redis_conn, _queue
    if _queue is not None:
        return _queue
    settings = get_settings()
    redis_url = settings.redis_url.strip()
    if not redis_url:
        raise RuntimeError("REDIS_URL is required for background job queue")
    try:
        _redis_conn = Redis.from_url(redis_url, decode_responses=True)
        _redis_conn.ping()
    except Exception as exc:
        raise RuntimeError(f"Redis unavailable at {redis_url}: {exc}") from exc
    _queue = rq.Queue("batimatch", connection=_redis_conn)
    return _queue


# ---------------------------------------------------------------------------
# Email jobs
# ---------------------------------------------------------------------------

def enqueue_verification_email(
    to_email: str,
    full_name: str,
    code: str,
    expires_minutes: int,
) -> rq.job.Job:
    """Queue a verification OTP email to be sent by a worker."""
    queue = _get_queue()
    return queue.enqueue_call(
        func=send_verification_email_job,
        kwargs={
            "to_email": to_email,
            "full_name": full_name,
            "code": code,
            "expires_minutes": expires_minutes,
        },
        job_timeout=60,
        job_id=f"verify_email:{to_email}",
    )


def send_verification_email_job(
    *,
    to_email: str,
    full_name: str,
    code: str,
    expires_minutes: int,
) -> None:
    """RQ job: send a verification OTP email (runs in worker process)."""
    svc = get_email_service()
    svc.send_verification_otp(
        to_email=to_email,
        full_name=full_name,
        code=code,
        expires_minutes=expires_minutes,
    )


# ---------------------------------------------------------------------------
# 3D model generation jobs
# ---------------------------------------------------------------------------

def enqueue_model_generation(
    supplier_id: str,
    spec: dict[str, Any],
) -> rq.job.Job:
    """Queue a 3D building model generation job."""
    queue = _get_queue()
    return queue.enqueue_call(
        func=build_model_job,
        kwargs={"supplier_id": supplier_id, "spec": spec},
        job_timeout=300,
        job_id=f"model_gen:{supplier_id}",
    )


def build_model_job(
    *,
    supplier_id: str,
    spec: dict[str, Any],
) -> dict[str, str]:
    """RQ job: build a GLB building model and save it to storage.

    Returns the storage key so the caller can update the SupplierBuildingModel
    record (private_key / public_url) once the worker finishes.
    """
    artifact = build_glb(spec)
    storage = get_storage_service()
    stored = storage.save_model(artifact, public=False)
    return {
        "supplier_id": supplier_id,
        "storage_key": stored.storage_key,
        "size_bytes": str(stored.size_bytes),
    }
