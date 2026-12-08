import uuid
from collections.abc import Iterable

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.catalogue import Category, Product, Supplier, SupplierDocument, SupplierBuildingPhoto
from app.models.identity import MediaFile


def load_media_urls(
    db: Session,
    file_ids: Iterable[uuid.UUID | None],
    *,
    public_only: bool = True,
) -> dict[uuid.UUID, str]:
    """Batch-fetch MediaFile URLs for a collection of optional file IDs."""
    ids = list({fid for fid in file_ids if fid is not None})
    if not ids:
        return {}
    stmt = select(MediaFile.id, MediaFile.url).where(MediaFile.id.in_(ids))
    if public_only:
        stmt = stmt.where(MediaFile.is_public.is_(True))
    return {row.id: row.url for row in db.execute(stmt).all()}


def collect_unused_media_key(db: Session, media_id: uuid.UUID | None) -> str | None:
    """Delete a MediaFile row if nothing references it anymore and return its storage_key."""
    if not media_id:
        return None
    db.flush()
    still_used = (
        db.scalar(select(SupplierBuildingPhoto.id).where(SupplierBuildingPhoto.media_file_id == media_id).limit(1)) is not None
        or db.scalar(select(Supplier.id).where(Supplier.logo_file_id == media_id).limit(1)) is not None
        or db.scalar(select(Supplier.id).where(Supplier.building_image_file_id == media_id).limit(1)) is not None
        or db.scalar(select(Category.id).where(Category.image_file_id == media_id).limit(1)) is not None
        or db.scalar(select(Product.id).where(Product.image_file_id == media_id).limit(1)) is not None
        or db.scalar(select(SupplierDocument.id).where(SupplierDocument.media_file_id == media_id).limit(1))
        is not None
    )
    if still_used:
        return None
    media = db.scalar(select(MediaFile).where(MediaFile.id == media_id))
    if not media:
        return None
    storage_key = media.storage_key
    db.delete(media)
    return storage_key
