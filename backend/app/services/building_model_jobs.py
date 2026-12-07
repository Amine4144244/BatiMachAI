"""Database-backed, leased generation jobs for approximate building models."""

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.models.catalogue import Supplier, SupplierBuildingModel, SupplierBuildingPhoto
from app.services.building_model_generator import GENERATOR_VERSION, build_glb
from app.services.storage import StorageService

ACTIVE = ("queued", "processing", "needs_review")
MAX_ATTEMPTS = 3
LEASE_SECONDS = 120


def photo_snapshot(db: Session, supplier_id: uuid.UUID) -> list[dict]:
    photos = db.scalars(select(SupplierBuildingPhoto).where(
        SupplierBuildingPhoto.supplier_id == supplier_id).order_by(SupplierBuildingPhoto.view)
    ).all()
    return [{"id": str(p.id), "media_file_id": str(p.media_file_id),
             "view": p.view, "hash": p.content_hash} for p in photos]


def inputs_current(db: Session, supplier: Supplier, model: SupplierBuildingModel) -> bool:
    return (supplier.building_photo_consent_at is not None
            and supplier.building_photo_consent_at == model.source_consent_at
            and photo_snapshot(db, supplier.id) == model.source_photos)


def invalidate_models(db: Session, supplier_id: uuid.UUID) -> list[str]:
    """Call while holding the supplier row lock; delete returned objects after commit."""
    models = db.scalars(select(SupplierBuildingModel).where(
        SupplierBuildingModel.supplier_id == supplier_id,
        SupplierBuildingModel.status.in_((*ACTIVE, "approved")),
    )).all()
    keys = []
    for model in models:
        if model.private_key:
            keys.append(model.private_key)
        if model.public_key:
            keys.append(model.public_key)
        model.status = "withdrawn" if model.status == "approved" else "superseded"
        model.private_key = model.public_key = model.public_url = None
        model.lease_token = model.lease_expires_at = None
    return keys


def enqueue_model(db: Session, supplier: Supplier, spec: dict) -> tuple[SupplierBuildingModel, list[str]]:
    snapshot = photo_snapshot(db, supplier.id)
    if supplier.building_photo_consent_at is None or len(snapshot) < 5 or not any(p["view"] == "front" for p in snapshot):
        raise ValueError("Five photos including front and current consent are required")
    active = db.scalars(select(SupplierBuildingModel).where(
        SupplierBuildingModel.supplier_id == supplier.id,
        SupplierBuildingModel.status.in_(ACTIVE),
    )).all()
    for model in active:
        if (model.generator_version == GENERATOR_VERSION and model.spec == spec and model.source_photos == snapshot
                and model.source_consent_at == supplier.building_photo_consent_at):
            return model, []
    keys = []
    for model in active:
        model.status = "superseded"
        if model.private_key:
            keys.append(model.private_key)
        model.private_key = None
        model.lease_token = model.lease_expires_at = None
    model = SupplierBuildingModel(supplier_id=supplier.id, status="queued", generator_version=GENERATOR_VERSION,
                                  spec=spec, source_photos=snapshot,
                                  source_consent_at=supplier.building_photo_consent_at)
    db.add(model)
    db.flush()
    return model, keys


def process_one(db: Session, storage: StorageService) -> bool:
    """Claim one due row with SKIP LOCKED; return False only when the queue is idle."""
    now = datetime.now(timezone.utc)
    job = db.scalar(select(SupplierBuildingModel).where(or_(
        and_(SupplierBuildingModel.status == "queued",
             or_(SupplierBuildingModel.lease_expires_at.is_(None), SupplierBuildingModel.lease_expires_at <= now)),
        and_(SupplierBuildingModel.status == "processing", SupplierBuildingModel.lease_expires_at <= now),
    )).order_by(SupplierBuildingModel.created_at, SupplierBuildingModel.id)
        .with_for_update(skip_locked=True).limit(1))
    if job is None:
        return False
    if job.generator_version != GENERATOR_VERSION:
        job.status, job.error_code = "failed", "unsupported_generator_version"
        job.lease_token = job.lease_expires_at = None
        db.commit()
        return True
    if job.attempts >= MAX_ATTEMPTS:
        job.status, job.error_code = "failed", "attempts_exhausted"
        job.lease_token = job.lease_expires_at = None
        db.commit()
        return True
    token = uuid.uuid4()
    job_id, supplier_id, spec = job.id, job.supplier_id, dict(job.spec)
    job.status = "processing"
    job.attempts += 1
    job.lease_token = token
    job.lease_expires_at = now + timedelta(seconds=LEASE_SECONDS)
    job.error_code = None
    db.commit()

    stored_key = None
    try:
        artifact = build_glb(spec)
        stored_key = storage.save_model(artifact, public=False).storage_key
        # All mutators acquire the supplier lock first, preventing publication
        # over a changed photo set or revoked consent.
        supplier = db.scalar(select(Supplier).where(Supplier.id == supplier_id).with_for_update())
        current = db.scalar(select(SupplierBuildingModel).where(SupplierBuildingModel.id == job_id).with_for_update())
        if (not supplier or not current or current.status != "processing"
                or current.lease_token != token or not inputs_current(db, supplier, current)):
            if current and current.lease_token == token and current.status == "processing":
                current.status = "superseded"
                current.lease_token = current.lease_expires_at = None
            db.commit()
            storage.delete(stored_key)
            return True
        current.private_key = stored_key
        current.status = "needs_review"
        current.lease_token = current.lease_expires_at = None
        db.commit()
        return True
    except Exception as exc:
        db.rollback()
        if stored_key:
            storage.delete(stored_key)
        current = db.scalar(select(SupplierBuildingModel).where(SupplierBuildingModel.id == job_id).with_for_update())
        if current and current.status == "processing" and current.lease_token == token:
            current.status = "failed" if current.attempts >= MAX_ATTEMPTS else "queued"
            current.error_code = type(exc).__name__[:100]
            current.lease_token = None
            current.lease_expires_at = None if current.status == "failed" else datetime.now(timezone.utc) + timedelta(seconds=30 * 2 ** (current.attempts - 1))
            db.commit()
        else:
            db.rollback()
        return True
