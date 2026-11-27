"""Validated image processing. Output is always re-encoded WebP (strips metadata and any payload)."""
import io
import secrets
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from app.core.config import get_settings

ALLOWED = {"JPEG", "PNG", "WEBP"}
MAX_SIDE = 1600


class ImageError(ValueError):
    pass


def process_and_store(data: bytes) -> str:
    s = get_settings()
    if len(data) > s.max_upload_bytes:
        raise ImageError("Image exceeds the size limit")
    try:
        img = Image.open(io.BytesIO(data))
        fmt = img.format
        img.verify()
        img = Image.open(io.BytesIO(data))
    except (UnidentifiedImageError, OSError) as e:
        raise ImageError("File is not a valid image") from e
    if fmt not in ALLOWED:
        raise ImageError("Only JPEG, PNG and WebP images are allowed")
    img = img.convert("RGBA" if img.mode in ("RGBA", "LA", "P") else "RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    key = f"products/{secrets.token_hex(12)}.webp"
    path = Path(s.media_dir) / key
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "WEBP", quality=82, method=4)
    return key
