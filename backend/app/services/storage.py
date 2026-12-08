import re
import json
import struct
import uuid
from abc import ABC, abstractmethod
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from fastapi import HTTPException, status

from app.core.config import get_settings

PUBLIC_PURPOSES = {"category_image", "product_image", "supplier_logo", "supplier_building_cover"}
PRIVATE_PURPOSES = {"supplier_doc", "rfq_attachment", "supplier_building_photo"}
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


def _validate_and_prepare(
    *,
    purpose: str,
    filename: str,
    content: bytes,
    max_bytes: int,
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
    if size_bytes > max_bytes:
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
    if purpose == "supplier_building_photo":
        allowed_mimes = PUBLIC_ALLOWED_MIMES
    if detected_mime not in allowed_mimes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ce format n'est pas autorisé pour cette catégorie de fichier.",
        )

    if claimed_mime and claimed_mime != "application/octet-stream" and claimed_mime != detected_mime:
        if not (claimed_mime == "image/jpg" and detected_mime == "image/jpeg"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Le type MIME déclaré ne correspond pas au fichier.",
            )

    visibility = "public" if is_public else "private"
    unique_name = f"{uuid.uuid4().hex}_{safe_name}"
    storage_key = f"{visibility}/{purpose}/{unique_name}"
    return StoredObject(
        storage_key=storage_key,
        is_public=is_public,
        mime_type=detected_mime,
        size_bytes=size_bytes,
        original_filename=safe_name,
    )


class StorageService(ABC):
    """Abstraction over file storage supporting local disk and Cloudflare R2."""

    max_bytes: int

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
    def public_url(self, storage_key: str) -> str:
        raise NotImplementedError

    @abstractmethod
    def open_stream(self, storage_key: str) -> Iterator[bytes]:
        raise NotImplementedError

    @abstractmethod
    def delete(self, storage_key: str) -> None:
        raise NotImplementedError

    @abstractmethod
    def save_model(self, content: bytes, *, public: bool) -> StoredObject:
        raise NotImplementedError


def validate_model_glb(content: bytes) -> None:
    """Accept only a bounded, self-contained GLB with embedded geometry."""
    if len(content) > 5 * 1024 * 1024 or len(content) < 28:
        raise ValueError("GLB size outside supported range")
    magic, version, total = struct.unpack_from("<III", content)
    if magic != 0x46546C67 or version != 2 or total != len(content):
        raise ValueError("Invalid GLB header")
    json_size, kind = struct.unpack_from("<II", content, 12)
    if kind != 0x4E4F534A or json_size > len(content) - 28 or json_size % 4:
        raise ValueError("Invalid GLB JSON chunk")
    binary_size, binary_kind = struct.unpack_from("<II", content, 20 + json_size)
    if binary_kind != 0x004E4942 or 28 + json_size + binary_size != len(content):
        raise ValueError("Invalid GLB binary chunk")
    document = json.loads(content[20:20 + json_size])
    if document.get("asset", {}).get("version") != "2.0" or not document.get("meshes"):
        raise ValueError("GLB needs a glTF 2 mesh")
    if any("uri" in entry for name in ("buffers", "images") for entry in document.get(name, [])):
        raise ValueError("External GLB resources are forbidden")
    if any(entry.get("componentType") not in (5123, 5126) for entry in document.get("accessors", [])):
        raise ValueError("Unsupported GLB accessor")
    buffers = document.get("buffers", [])
    if len(buffers) != 1 or not 0 < buffers[0].get("byteLength", 0) <= binary_size:
        raise ValueError("Invalid GLB embedded buffer")
    if any(view.get("buffer") != 0 or view.get("byteOffset", 0) + view.get("byteLength", 0) > binary_size
           for view in document.get("bufferViews", [])):
        raise ValueError("Invalid GLB buffer view")
    accessors = document.get("accessors", [])
    meshes = document["meshes"]
    triangles = 0
    for node in document.get("nodes", []):
        mesh_index = node.get("mesh")
        if mesh_index is None:
            continue
        if not isinstance(mesh_index, int) or not 0 <= mesh_index < len(meshes):
            raise ValueError("Invalid GLB mesh reference")
        for primitive in meshes[mesh_index].get("primitives", []):
            accessor_index = primitive.get("indices")
            if primitive.get("mode", 4) != 4 or not isinstance(accessor_index, int) or not 0 <= accessor_index < len(accessors):
                raise ValueError("Only indexed GLB triangles are supported")
            triangles += accessors[accessor_index].get("count", 0) // 3
    if not 0 < triangles <= 20000:
        raise ValueError("GLB triangle budget exceeded")


def _model_object(content: bytes, *, public: bool) -> StoredObject:
    validate_model_glb(content)
    visibility = "public" if public else "private"
    return StoredObject(storage_key=f"{visibility}/supplier_building_model/{uuid.uuid4().hex}.glb",
                        is_public=public, mime_type="model/gltf-binary",
                        size_bytes=len(content), original_filename="building-model.glb")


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
        stored = _validate_and_prepare(
            purpose=purpose,
            filename=filename,
            content=content,
            max_bytes=self.max_bytes,
            claimed_mime=claimed_mime,
        )
        target_path = self.resolve_path(stored.storage_key)
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(content)
        return stored

    def save_model(self, content: bytes, *, public: bool) -> StoredObject:
        stored = _model_object(content, public=public)
        if len(content) > self.max_bytes:
            raise ValueError("GLB exceeds storage upload limit")
        target = self.resolve_path(stored.storage_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        return stored

    def public_url(self, storage_key: str) -> str:
        return f"/uploads/{storage_key}"

    def resolve_path(self, storage_key: str) -> Path:
        candidate = (self.base_dir / storage_key).resolve()
        if self.base_dir not in candidate.parents:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Chemin de stockage invalide.",
            )
        return candidate

    def open_stream(self, storage_key: str) -> Iterator[bytes]:
        target = self.resolve_path(storage_key)
        if not target.exists() or not target.is_file():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Fichier absent du disque.",
            )

        def _iter_file() -> Iterator[bytes]:
            with target.open("rb") as fh:
                while chunk := fh.read(64 * 1024):
                    yield chunk

        return _iter_file()

    def delete(self, storage_key: str) -> None:
        target = self.resolve_path(storage_key)
        if target.exists() and target.is_file():
            target.unlink()


class R2StorageService(StorageService):
    """Cloudflare R2 S3-compatible storage splitting public media and private documents."""

    def __init__(
        self,
        *,
        client: Any,
        public_bucket: str,
        private_bucket: str,
        public_base_url: str,
        max_bytes: int,
    ) -> None:
        self.client = client
        self.public_bucket = public_bucket
        self.private_bucket = private_bucket
        self.public_base_url = public_base_url.rstrip("/")
        self.max_bytes = max_bytes

    def _bucket_for_key(self, storage_key: str) -> str:
        if storage_key.startswith("public/"):
            return self.public_bucket
        if storage_key.startswith("private/"):
            return self.private_bucket
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chemin de stockage invalide.",
        )

    def save(
        self,
        purpose: str,
        filename: str,
        content: bytes,
        claimed_mime: str | None = None,
    ) -> StoredObject:
        stored = _validate_and_prepare(
            purpose=purpose,
            filename=filename,
            content=content,
            max_bytes=self.max_bytes,
            claimed_mime=claimed_mime,
        )
        bucket = self._bucket_for_key(stored.storage_key)
        put_kwargs: dict[str, Any] = {
            "Bucket": bucket,
            "Key": stored.storage_key,
            "Body": content,
            "ContentType": stored.mime_type,
        }
        if stored.is_public:
            put_kwargs["CacheControl"] = "public, max-age=31536000, immutable"
        self.client.put_object(**put_kwargs)
        return stored

    def save_model(self, content: bytes, *, public: bool) -> StoredObject:
        stored = _model_object(content, public=public)
        if len(content) > self.max_bytes:
            raise ValueError("GLB exceeds storage upload limit")
        kwargs: dict[str, Any] = {"Bucket": self._bucket_for_key(stored.storage_key), "Key": stored.storage_key,
                                  "Body": content, "ContentType": stored.mime_type}
        if public:
            kwargs["CacheControl"] = "public, max-age=31536000, immutable"
        self.client.put_object(**kwargs)
        return stored

    def public_url(self, storage_key: str) -> str:
        return f"{self.public_base_url}/{storage_key.lstrip('/')}"

    def open_stream(self, storage_key: str) -> Iterator[bytes]:
        from botocore.exceptions import ClientError

        bucket = self._bucket_for_key(storage_key)
        try:
            obj = self.client.get_object(Bucket=bucket, Key=storage_key)
        except ClientError as exc:
            code = str(exc.response.get("Error", {}).get("Code", ""))
            if code in {"NoSuchKey", "404", "NotFound"}:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Fichier absent du stockage.",
                ) from exc
            raise

        body = obj["Body"]

        def _iter_body() -> Iterator[bytes]:
            try:
                for chunk in body.iter_chunks(chunk_size=64 * 1024):
                    if chunk:
                        yield chunk
            finally:
                body.close()

        return _iter_body()

    def delete(self, storage_key: str) -> None:
        from botocore.exceptions import ClientError

        bucket = self._bucket_for_key(storage_key)
        try:
            self.client.delete_object(Bucket=bucket, Key=storage_key)
        except ClientError as exc:
            code = str(exc.response.get("Error", {}).get("Code", ""))
            if code not in {"NoSuchKey", "404", "NotFound"}:
                raise


def _create_r2_client():
    import boto3
    from botocore.config import Config

    settings = get_settings()
    return boto3.client(
        "s3",
        endpoint_url=settings.r2_endpoint_url,
        aws_access_key_id=settings.r2_access_key_id,
        aws_secret_access_key=settings.r2_secret_access_key,
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )


def get_storage_service() -> StorageService:
    settings = get_settings()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if settings.storage_backend == "r2":
        return R2StorageService(
            client=_create_r2_client(),
            public_bucket=settings.r2_public_bucket,
            private_bucket=settings.r2_private_bucket,
            public_base_url=settings.r2_public_base_url,
            max_bytes=max_bytes,
        )
    return LocalDiskStorage(
        base_dir=settings.resolved_upload_dir,
        max_bytes=max_bytes,
    )
