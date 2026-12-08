import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_optional_user
from app.core.database import get_db
from app.models.catalogue import Category, SupplierDocument, SupplierMember, SupplierBuildingPhoto
from app.models.identity import MediaFile, User, UserRole
from app.schemas.files import MediaFileResponse
from app.services.storage import StorageService, get_storage_service

router = APIRouter(prefix="/api/files", tags=["files"])


async def _read_bounded_upload(file: UploadFile, max_bytes: int | None) -> bytes:
    """Read upload stream in chunks, aborting early with 413 if it exceeds max_bytes."""
    chunks: list[bytes] = []
    total = 0
    chunk_size = 64 * 1024
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if max_bytes is not None and total > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="Le fichier dépasse la taille maximale autorisée.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


@router.post("/upload", response_model=MediaFileResponse, status_code=status.HTTP_201_CREATED)
async def upload_file(
    purpose: str = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
):
    if purpose == "product_image":
        raise HTTPException(403, "Les images des produits sont attribuées automatiquement par catégorie.")
    if purpose == "category_image" and current_user.role != UserRole.ADMIN:
        raise HTTPException(403, "Seul un administrateur peut gérer les images des catégories.")
    max_bytes = getattr(storage, "max_bytes", None)
    if purpose == "supplier_building_photo":
        raise HTTPException(400, "Utilisez la collection de photos du bâtiment pour cet envoi.")
    content = await _read_bounded_upload(file, max_bytes)
    stored = storage.save(
        purpose=purpose,
        filename=file.filename or "fichier",
        content=content,
        claimed_mime=file.content_type,
    )

    file_id = uuid.uuid4()
    url = storage.public_url(stored.storage_key) if stored.is_public else f"/api/files/{file_id}"

    media = MediaFile(
        id=file_id,
        uploaded_by_user_id=current_user.id,
        purpose=purpose,
        is_public=stored.is_public,
        original_filename=stored.original_filename,
        storage_key=stored.storage_key,
        url=url,
        mime_type=stored.mime_type,
        size_bytes=stored.size_bytes,
    )
    db.add(media)
    db.commit()
    db.refresh(media)
    return MediaFileResponse.model_validate(media)


def _user_can_access_private_file(db: Session, media: MediaFile, user: User | None) -> bool:
    if not user:
        return False
    if media.purpose == "supplier_building_photo":
        return user.role == UserRole.ADMIN or db.scalar(
            select(SupplierBuildingPhoto.id).join(SupplierMember, SupplierMember.supplier_id == SupplierBuildingPhoto.supplier_id)
            .where(SupplierBuildingPhoto.media_file_id == media.id, SupplierMember.user_id == user.id, SupplierMember.member_role == "owner")
        ) is not None
    if user.role == UserRole.ADMIN or media.uploaded_by_user_id == user.id:
        return True
    if media.purpose == "supplier_doc":
        doc = db.scalar(select(SupplierDocument).where(SupplierDocument.media_file_id == media.id))
        if doc:
            member = db.scalar(
                select(SupplierMember).where(
                    SupplierMember.supplier_id == doc.supplier_id,
                    SupplierMember.user_id == user.id,
                )
            )
            if member:
                return True
    return False


@router.get("/{file_id}")
def download_file(
    file_id: uuid.UUID,
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
):
    media = db.scalar(select(MediaFile).where(MediaFile.id == file_id))
    if not media:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fichier introuvable.")

    if not media.is_public and not _user_can_access_private_file(db, media, current_user):
        status_code = status.HTTP_401_UNAUTHORIZED if not current_user else status.HTTP_403_FORBIDDEN
        raise HTTPException(status_code=status_code, detail="Accès refusé à ce fichier.")

    stream = storage.open_stream(media.storage_key)
    return StreamingResponse(
        stream,
        media_type=media.mime_type,
        headers={"Content-Disposition": f'inline; filename="{media.original_filename}"', **({"Cache-Control": "private, no-store"} if not media.is_public else {})},
    )


@router.delete("/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_file(
    file_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
):
    media = db.scalar(select(MediaFile).where(MediaFile.id == file_id))
    if not media:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fichier introuvable.")

    if current_user.role != UserRole.ADMIN and media.uploaded_by_user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Suppression non autorisée.")

    if db.scalar(select(Category.id).where(Category.image_file_id == file_id).limit(1)) is not None:
        raise HTTPException(409, "Remplacez cette image depuis le catalogue administrateur.")
    storage_key = media.storage_key
    if media.purpose == "supplier_building_photo":
        raise HTTPException(409, "Supprimez cette photo depuis la collection du bâtiment.")
    db.delete(media)
    db.commit()
    storage.delete(storage_key)
