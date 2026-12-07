"""Supplier requests and admin review for approximate building models."""

import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.building_photos import _owner_supplier
from app.api.deps import get_current_user, require_admin, require_supplier
from app.core.database import get_db
from app.core.rate_limit import enforce_rate_limit
from app.models.catalogue import Supplier, SupplierBuildingModel, SupplierMember, VerificationStatus
from app.models.identity import User, UserRole
from app.models.operations import AuditLog
from app.services.building_model_jobs import enqueue_model, inputs_current
from app.services.storage import StorageService, get_storage_service, validate_model_glb

supplier_router = APIRouter(prefix="/api/supplier/building-models", tags=["building-models"])
admin_router = APIRouter(prefix="/api/admin/building-models", tags=["building-models"])
preview_router = APIRouter(prefix="/api/building-models", tags=["building-models"])


class ModelSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")
    width_m: float = Field(default=18, ge=5, le=100, allow_inf_nan=False)
    depth_m: float = Field(default=24, ge=5, le=150, allow_inf_nan=False)
    height_m: float = Field(default=6.5, ge=3, le=30, allow_inf_nan=False)
    accent: Literal["orange", "blue", "green", "red", "neutral"] = "orange"
    front_style: Literal["storefront", "warehouse", "warehouse_showroom"] = "storefront"
    sign_text: str = Field(default="", max_length=60)
    front_bearing_deg: float = Field(default=0, ge=0, lt=360, allow_inf_nan=False)


class ReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["approve", "reject"]
    note: str | None = Field(default=None, max_length=1000)


def _payload(model: SupplierBuildingModel, supplier_name: str | None = None) -> dict:
    return {
        "id": model.id, "supplier_id": model.supplier_id, "supplier_name": supplier_name,
        "status": model.status, "spec": model.spec, "generator_version": model.generator_version,
        "created_at": model.created_at, "updated_at": model.updated_at,
        "attempts": model.attempts, "error_code": model.error_code,
        "review_note": model.review_note, "reviewed_at": model.reviewed_at,
        "preview_url": f"/api/building-models/{model.id}/preview" if model.private_key and model.status in ("needs_review", "approved") else None,
        "public_url": model.public_url if model.status == "approved" else None,
        "photo_urls": [f"/api/files/{p['media_file_id']}" for p in model.source_photos],
    }


@supplier_router.get("")
def list_own_models(response: Response, user: User = Depends(require_supplier), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    supplier = _owner_supplier(db, user)
    models = db.scalars(select(SupplierBuildingModel).where(SupplierBuildingModel.supplier_id == supplier.id)
                        .order_by(SupplierBuildingModel.created_at.desc()).limit(10)).all()
    return [_payload(model) for model in models]


@supplier_router.post("", status_code=202, dependencies=[Depends(enforce_rate_limit("building-model-request", 10, 3600))])
def request_model(spec: ModelSpec, user: User = Depends(require_supplier), db: Session = Depends(get_db),
                  storage: StorageService = Depends(get_storage_service)):
    supplier = _owner_supplier(db, user, lock=True)
    try:
        model, stale_keys = enqueue_model(db, supplier, spec.model_dump())
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    db.commit()
    for key in stale_keys:
        storage.delete(key)
    return _payload(model)


@admin_router.get("")
def list_model_review_queue(response: Response, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    rows = db.execute(select(SupplierBuildingModel, Supplier.name)
                      .join(Supplier, Supplier.id == SupplierBuildingModel.supplier_id)
                      .where(SupplierBuildingModel.status.in_(("needs_review", "failed", "queued", "processing")))
                      .order_by(SupplierBuildingModel.created_at.desc()).limit(100)).all()
    return [_payload(model, name) for model, name in rows]


@admin_router.post("/{model_id}/review")
def review_model(model_id: uuid.UUID, payload: ReviewRequest, admin: User = Depends(require_admin),
                 db: Session = Depends(get_db), storage: StorageService = Depends(get_storage_service)):
    supplier_id = db.scalar(select(SupplierBuildingModel.supplier_id).where(SupplierBuildingModel.id == model_id))
    if supplier_id is None:
        raise HTTPException(404, "Modèle introuvable.")
    supplier = db.scalar(select(Supplier).where(Supplier.id == supplier_id).with_for_update())
    model = db.scalar(select(SupplierBuildingModel).where(SupplierBuildingModel.id == model_id).with_for_update())
    if model is None or supplier is None:
        raise HTTPException(404, "Modèle introuvable.")
    if model.status != "needs_review" or not model.private_key:
        raise HTTPException(409, "Ce modèle n'attend pas de validation.")
    if not inputs_current(db, supplier, model):
        raise HTTPException(409, "Les photos ou l'autorisation ont changé. Relancez la génération.")
    note = payload.note.strip() if payload.note else None
    if payload.action == "reject" and not note:
        raise HTTPException(422, "Indiquez la raison du refus.")
    stale_keys = []
    new_public = None
    try:
        if payload.action == "approve":
            content = bytearray()
            for chunk in storage.open_stream(model.private_key):
                content.extend(chunk)
                if len(content) > 5 * 1024 * 1024:
                    raise HTTPException(413, "Modèle trop volumineux.")
            validate_model_glb(content)
            new_public = storage.save_model(bytes(content), public=True)
            previous = db.scalar(select(SupplierBuildingModel).where(
                SupplierBuildingModel.supplier_id == supplier.id, SupplierBuildingModel.status == "approved",
            ).with_for_update())
            if previous:
                previous.status = "superseded"
                if previous.public_key:
                    stale_keys.append(previous.public_key)
                if previous.private_key:
                    stale_keys.append(previous.private_key)
                    previous.private_key = None
                previous.public_key = previous.public_url = None
                # The partial unique index permits only one approved model;
                # flush the old status before approving its replacement.
                db.flush()
            model.status = "approved"
            model.public_key = new_public.storage_key
            model.public_url = storage.public_url(new_public.storage_key)
        else:
            model.status = "rejected"
            stale_keys.append(model.private_key)
            model.private_key = None
        model.review_note = note
        model.reviewed_by_user_id = admin.id
        model.reviewed_at = datetime.now(timezone.utc)
        db.add(AuditLog(actor_user_id=admin.id, action=f"building_model.{payload.action}",
                        entity_type="supplier_building_model", entity_id=str(model.id),
                        details={"supplier_id": str(supplier.id), "note": note}))
        db.commit()
    except Exception:
        db.rollback()
        if new_public:
            storage.delete(new_public.storage_key)
        raise
    for key in stale_keys:
        storage.delete(key)
    return _payload(model, supplier.name)


@preview_router.get("/{model_id}/preview")
def preview_model(model_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db),
                  storage: StorageService = Depends(get_storage_service)):
    model = db.get(SupplierBuildingModel, model_id)
    if not model or not model.private_key or model.status not in ("needs_review", "approved"):
        raise HTTPException(404, "Aperçu indisponible.")
    if user.role != UserRole.ADMIN:
        owner = db.scalar(select(SupplierMember.id).where(
            SupplierMember.supplier_id == model.supplier_id, SupplierMember.user_id == user.id,
            SupplierMember.member_role == "owner"))
        if owner is None:
            raise HTTPException(403, "Accès refusé à ce modèle.")
    return StreamingResponse(storage.open_stream(model.private_key), media_type="model/gltf-binary",
                             headers={"Cache-Control": "private, no-store", "Content-Disposition": "attachment; filename=building-model.glb"})


@preview_router.get("/{model_id}/public")
def public_model(model_id: uuid.UUID, db: Session = Depends(get_db),
                 storage: StorageService = Depends(get_storage_service)):
    row = db.execute(select(SupplierBuildingModel, Supplier).join(
        Supplier, Supplier.id == SupplierBuildingModel.supplier_id,
    ).where(SupplierBuildingModel.id == model_id)).first()
    if not row:
        raise HTTPException(404, "Modèle indisponible.")
    model, supplier = row
    if (model.status != "approved" or not model.public_key
            or model.source_consent_at != supplier.building_photo_consent_at
            or not supplier.is_active or supplier.verification_status != VerificationStatus.VERIFIED
            or supplier.location_review_status != "approved" or supplier.location_consent_at is None
            or supplier.location_withdrawn_at is not None):
        raise HTTPException(404, "Modèle indisponible.")
    return StreamingResponse(storage.open_stream(model.public_key), media_type="model/gltf-binary",
                             headers={"Cache-Control": "no-store"})
