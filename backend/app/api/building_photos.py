import uuid
from datetime import datetime, timezone
from enum import Enum

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from pydantic import BaseModel, StrictBool
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.api.deps import require_supplier
from app.api.files import _read_bounded_upload
from app.core.database import get_db
from app.models.catalogue import Supplier, SupplierBuildingPhoto, SupplierMember
from app.models.identity import MediaFile, User
from app.services.building_photos import prepare_building_photo
from app.services.building_model_jobs import invalidate_models
from app.services.media import collect_unused_media_key
from app.services.storage import StorageService, get_storage_service

router = APIRouter(prefix="/api/supplier/building-photos", tags=["building-photos"])


class BuildingView(str, Enum):
    FRONT = "front"
    LEFT = "left"
    RIGHT = "right"
    REAR = "rear"
    ANGLE_LEFT = "angle_left"
    ANGLE_RIGHT = "angle_right"


class PhotoResponse(BaseModel):
    id: uuid.UUID
    media_file_id: uuid.UUID
    view: BuildingView
    position: int
    download_url: str


class CollectionResponse(BaseModel):
    photos: list[PhotoResponse]
    consent_at: datetime | None
    ready_for_generation: bool


class ConsentRequest(BaseModel):
    consent: StrictBool


def _owner_supplier(db: Session, user: User, *, lock: bool = False) -> Supplier:
    stmt = select(Supplier).join(SupplierMember).where(
        SupplierMember.user_id == user.id, SupplierMember.member_role == "owner",
    )
    if lock:
        stmt = stmt.with_for_update(of=Supplier)
    supplier = db.scalar(stmt)
    if not supplier:
        raise HTTPException(403, "Accès réservé au propriétaire de l’entreprise.")
    return supplier


def _collection(db: Session, supplier: Supplier) -> CollectionResponse:
    photos = db.scalars(select(SupplierBuildingPhoto).where(SupplierBuildingPhoto.supplier_id == supplier.id)).all()
    order = list(BuildingView)
    photos.sort(key=lambda photo: order.index(BuildingView(photo.view)))
    return CollectionResponse(
        photos=[PhotoResponse(id=p.id, media_file_id=p.media_file_id, view=p.view,
                              position=order.index(BuildingView(p.view)), download_url=f"/api/files/{p.media_file_id}") for p in photos],
        consent_at=supplier.building_photo_consent_at,
        ready_for_generation=len(photos) >= 5 and supplier.building_photo_consent_at is not None,
    )


@router.get("", response_model=CollectionResponse)
def get_collection(response: Response, user: User = Depends(require_supplier), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return _collection(db, _owner_supplier(db, user))


@router.put("/consent", response_model=CollectionResponse)
def consent_collection(payload: ConsentRequest, user: User = Depends(require_supplier), db: Session = Depends(get_db)):
    supplier = _owner_supplier(db, user, lock=True)
    if not payload.consent:
        raise HTTPException(400, "Utilisez le retrait du consentement pour supprimer les photos.")
    if len(_collection(db, supplier).photos) < 5:
        raise HTTPException(400, "Ajoutez au moins cinq photos distinctes avant de confirmer.")
    supplier.building_photo_consent_at = datetime.now(timezone.utc)
    db.commit()
    return _collection(db, supplier)


@router.put("/{view}", response_model=CollectionResponse)
async def upload_photo(
    view: BuildingView, file: UploadFile = File(...),
    user: User = Depends(require_supplier), db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
):
    # Authenticate ownership before reading/decoding potentially expensive images.
    supplier = _owner_supplier(db, user, lock=True)
    content = await _read_bounded_upload(file, storage.max_bytes)
    content, fingerprint = await run_in_threadpool(prepare_building_photo, content, file.filename or "photo", file.content_type, storage.max_bytes)
    photos = db.scalars(select(SupplierBuildingPhoto).where(SupplierBuildingPhoto.supplier_id == supplier.id)).all()
    existing = next((p for p in photos if p.view == view.value), None)
    if any(p.content_hash == fingerprint and p is not existing for p in photos):
        raise HTTPException(409, "Cette photo est déjà présente. Choisissez une autre vue.")
    if existing and existing.content_hash == fingerprint:
        return _collection(db, supplier)
    # Six fixed unique view slots enforce the cap even across concurrent requests.
    if not existing and len(photos) >= 6:
        raise HTTPException(409, "Six photos maximum. Remplacez une vue existante.")
    stored = storage.save("supplier_building_photo", f"building-{view.value}.jpg", content, "image/jpeg")
    stale_key = None
    model_keys = []
    try:
        media = MediaFile(id=uuid.uuid4(), uploaded_by_user_id=user.id, purpose="supplier_building_photo",
                          is_public=False, original_filename=stored.original_filename, storage_key=stored.storage_key,
                          mime_type=stored.mime_type, size_bytes=stored.size_bytes, url="")
        media.url = f"/api/files/{media.id}"
        db.add(media)
        db.flush()
        if existing:
            old_media_id = existing.media_file_id
            existing.media_file_id, existing.content_hash = media.id, fingerprint
            db.flush()
            stale_key = collect_unused_media_key(db, old_media_id)
        else:
            db.add(SupplierBuildingPhoto(supplier_id=supplier.id, media_file_id=media.id, view=view.value, content_hash=fingerprint))
        supplier.building_photo_consent_at = None
        model_keys = invalidate_models(db, supplier.id)
        db.commit()
    except Exception:
        db.rollback()
        storage.delete(stored.storage_key)
        raise
    if stale_key:
        storage.delete(stale_key)
    for key in model_keys:
        storage.delete(key)
    return _collection(db, supplier)


@router.delete("", response_model=CollectionResponse)
def withdraw_collection(user: User = Depends(require_supplier), db: Session = Depends(get_db), storage: StorageService = Depends(get_storage_service)):
    supplier = _owner_supplier(db, user, lock=True)
    photos = db.scalars(select(SupplierBuildingPhoto).where(SupplierBuildingPhoto.supplier_id == supplier.id)).all()
    keys = []
    for photo in photos:
        media_id = photo.media_file_id
        db.delete(photo)
        key = collect_unused_media_key(db, media_id)
        if key:
            keys.append(key)
    supplier.building_photo_consent_at = None
    keys.extend(invalidate_models(db, supplier.id))
    db.commit()
    for key in keys:
        storage.delete(key)
    return _collection(db, supplier)


@router.delete("/{view}", response_model=CollectionResponse)
def delete_photo(view: BuildingView, user: User = Depends(require_supplier), db: Session = Depends(get_db), storage: StorageService = Depends(get_storage_service)):
    supplier = _owner_supplier(db, user, lock=True)
    photo = db.scalar(select(SupplierBuildingPhoto).where(SupplierBuildingPhoto.supplier_id == supplier.id, SupplierBuildingPhoto.view == view.value))
    key = None
    if photo:
        media_id = photo.media_file_id
        db.delete(photo)
        key = collect_unused_media_key(db, media_id)
    supplier.building_photo_consent_at = None
    model_keys = invalidate_models(db, supplier.id)
    db.commit()
    if key:
        storage.delete(key)
    for model_key in model_keys:
        storage.delete(model_key)
    return _collection(db, supplier)
