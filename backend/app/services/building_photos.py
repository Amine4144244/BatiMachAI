import hashlib
import warnings
from io import BytesIO

from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

from app.services.storage import _validate_and_prepare


def prepare_building_photo(content: bytes, filename: str, claimed_mime: str | None, max_bytes: int) -> tuple[bytes, str]:
    """Decode, orient and re-encode with no original metadata or filename."""
    _validate_and_prepare(purpose="supplier_building_photo", filename=filename, content=content, claimed_mime=claimed_mime, max_bytes=max_bytes)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(content)) as image:
                if image.width * image.height > 24_000_000 or getattr(image, "n_frames", 1) != 1:
                    raise HTTPException(400, "Image trop grande ou animée. Maximum : 24 mégapixels.")
                image.load()
                image = ImageOps.exif_transpose(image).convert("RGB")
                # Use a fresh image to drop EXIF, GPS, XMP, comments and ICC data.
                clean = Image.new("RGB", image.size)
                clean.paste(image)
                fingerprint = hashlib.sha256(str(clean.size).encode() + clean.tobytes()).hexdigest()
                output = BytesIO()
                clean.save(output, format="JPEG", quality=90)
                result = output.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise HTTPException(400, "Image invalide ou impossible à décoder.") from exc
    if len(result) > max_bytes:
        raise HTTPException(413, "Image traitée trop volumineuse. Réduisez sa résolution.")
    return result, fingerprint
