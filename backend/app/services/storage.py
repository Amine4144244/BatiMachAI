import re
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path

from fastapi import HTTPException, status

from app.core.config import get_settings

PUBLIC_PURPOSES = {"product_image", "supplier_logo"}
PRIVATE_PURPOSES = {"supplier_doc", "rfq_attachment"}
ALLOWED_PURPOSES = PUBLIC_PURPOSES | PRIVATE_PURPOSES

MIME_BY_EXTENSION = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
}

PUBLIC_ALLOWED_MIMES = {"image/jpeg", "image/png", "image/webp"}
PRIVATE_ALLOWED_MIMES = PUBLIC_ALLOWED_MIMES | {"application/pdf"}


def _detect_magic_mime(content: bytes) -> str | None:
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    if content.startswith(b"%PDF-"):
        return "application/pdf"
    return None


def _sanitize_filename(filename: str) -> str:
    base = Path(filename or "fichier").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned[:120] or "fichier"


@dataclass(frozen=True)
class StoredObject:
    storage_key: str
    is_public: bool
    mime_type: str
    size_bytes: int
    original_filename: str


class StorageService(ABC):
    """Abstraction over file storage so local disk can later swap to S3-compatible storage."""

    @abstractmethod
    def save(
        self,
        purpose: str,
        filename: str,
        content: bytes,
        claimed_mime: str | None = None,
    ) -> StoredObject:
        raise NotImplementedError

    @abstractmethod
    def resolve_path(self, storage_key: str) -> Path:
        raise NotImplementedError

    @abstractmethod
    def delete(self, storage_key: str) -> None:
        raise NotImplementedError


class LocalDiskStorage(StorageService):
    def __init__(self, base_dir: Path, max_bytes: int) -> None:
        self.base_dir = base_dir.resolve()
        self.max_bytes = max_bytes

    def save(
        self,
        purpose: str,
        filename: str,
        content: bytes,
        claimed_mime: str | None = None,
    ) -> StoredObject:
        if purpose not in ALLOWED_PURPOSES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Usage de fichier non pris en charge : {purpose}",
            )

        size_bytes = len(content)
        if size_bytes == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Le fichier est vide.",
            )
        if size_bytes > self.max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="Le fichier dépasse la taille maximale autorisée.",
            )

        safe_name = _sanitize_filename(filename)
        ext = Path(safe_name).suffix.lower()
        expected_mime = MIME_BY_EXTENSION.get(ext)
        detected_mime = _detect_magic_mime(content)

        if not expected_mime or not detected_mime or expected_mime != detected_mime:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Type de fichier invalide ou contenu non conforme à l'extension.",
            )

        is_public = purpose in PUBLIC_PURPOSES
        allowed_mimes = PUBLIC_ALLOWED_MIMES if is_public else PRIVATE_ALLOWED_MIMES
        if detected_mime not in allowed_mimes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Ce format n'est pas autorisé pour cette catégorie de fichier.",
            )

        if claimed_mime and claimed_mime != "application/octet-stream" and claimed_mime != detected_mime:
            # Accept image/jpg alias sometimes sent by browsers
            if not (claimed_mime == "image/jpg" and detected_mime == "image/jpeg"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Le type MIME déclaré ne correspond pas au fichier.",
                )

        visibility = "public" if is_public else "private"
        unique_name = f"{uuid.uuid4().hex}_{safe_name}"
        storage_key = f"{visibility}/{purpose}/{unique_name}"
        target_path = self.resolve_path(storage_key)
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(content)

        return StoredObject(
            storage_key=storage_key,
            is_public=is_public,
            mime_type=detected_mime,
            size_bytes=size_bytes,
            original_filename=safe_name,
        )

    def resolve_path(self, storage_key: str) -> Path:
        candidate = (self.base_dir / storage_key).resolve()
        if self.base_dir not in candidate.parents:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Chemin de stockage invalide.",
            )
        return candidate

    def delete(self, storage_key: str) -> None:
        target = self.resolve_path(storage_key)
        if target.exists() and target.is_file():
            target.unlink()


def get_storage_service() -> StorageService:
    settings = get_settings()
    return LocalDiskStorage(
        base_dir=settings.resolved_upload_dir,
        max_bytes=settings.max_upload_mb * 1024 * 1024,
    )
