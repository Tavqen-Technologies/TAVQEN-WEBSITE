"""Image validation and optimization for media library uploads.

* Only raster formats are accepted (SVG is rejected: it can carry scripts).
* The extension, declared content type and the *decoded* format must agree.
* Images are re-encoded (strips metadata such as GPS EXIF), downscaled to a
  maximum edge, and stored as WebP unless they are animated GIFs.
"""

from __future__ import annotations

import io
from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import InMemoryUploadedFile, UploadedFile
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED = {
    # extension: (Pillow format, mime types)
    ".jpg": ("JPEG", {"image/jpeg"}),
    ".jpeg": ("JPEG", {"image/jpeg"}),
    ".png": ("PNG", {"image/png"}),
    ".webp": ("WEBP", {"image/webp"}),
    ".gif": ("GIF", {"image/gif"}),
}
MAX_EDGE = 2560
MAX_PIXELS = 40_000_000  # decompression-bomb guard

Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def validate_and_optimize(upload: UploadedFile) -> tuple[UploadedFile, str]:
    """Return (processed file, mime type) or raise ValidationError."""
    ext = Path(upload.name or "").suffix.lower()
    if ext not in ALLOWED:
        raise ValidationError("Unsupported file type. Upload JPG, PNG, WebP or GIF images.")
    if upload.size > settings.MEDIA_MAX_IMAGE_BYTES:
        limit_mb = settings.MEDIA_MAX_IMAGE_BYTES // (1024 * 1024)
        raise ValidationError(f"Image is too large. The maximum size is {limit_mb} MB.")
    expected_format, mimes = ALLOWED[ext]
    declared = (getattr(upload, "content_type", "") or "").lower()
    if declared and declared not in mimes and declared != "application/octet-stream":
        raise ValidationError("The file content type does not match its extension.")

    try:
        upload.seek(0)
        probe = Image.open(upload)
        probe.verify()  # structural check
        upload.seek(0)
        image = Image.open(upload)
        image.load()
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ValidationError("The file is not a valid image.") from exc

    if image.format != expected_format:
        raise ValidationError("The file content does not match its extension.")

    if image.format == "GIF" and getattr(image, "is_animated", False):
        upload.seek(0)
        return upload, "image/gif"

    image = ImageOps.exif_transpose(image)
    if max(image.size) > MAX_EDGE:
        image.thumbnail((MAX_EDGE, MAX_EDGE), Image.Resampling.LANCZOS)
    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA" if "A" in image.getbands() or image.mode == "P" else "RGB")

    buffer = io.BytesIO()
    image.save(buffer, format="WEBP", quality=84, method=5)
    buffer.seek(0)
    new_name = f"{Path(upload.name).stem}.webp"
    processed = InMemoryUploadedFile(buffer, "file", new_name, "image/webp", buffer.getbuffer().nbytes, None)
    return processed, "image/webp"
