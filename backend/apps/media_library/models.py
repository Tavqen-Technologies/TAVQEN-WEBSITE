from __future__ import annotations

import uuid
from pathlib import Path

from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel


def media_upload_path(instance, filename: str) -> str:
    ext = Path(filename).suffix.lower() or ".bin"
    return f"library/{instance.created_at_folder()}/{uuid.uuid4().hex}{ext}"


class MediaAsset(TimeStampedModel):
    """A reusable, validated image in the media library."""

    class Category(models.TextChoices):
        BRAND = "brand", "Brand and logos"
        HOME = "home", "Home"
        COMPANY = "company", "Company"
        SERVICES = "services", "Services"
        PRODUCTS = "products", "Products"
        PROJECTS = "projects", "Projects"
        CAREERS = "careers", "Careers"
        CONTACT = "contact", "Contact"
        ILLUSTRATIONS = "illustrations", "Illustrations"
        BACKGROUNDS = "backgrounds", "Backgrounds"
        DEFAULTS = "defaults", "Default and fallback images"
        OTHER = "other", "Other assets"

    file = models.ImageField(upload_to=media_upload_path, width_field="width", height_field="height")
    title = models.CharField(max_length=160, blank=True)
    alt_text = models.CharField(max_length=250, blank=True, help_text="Describe the image for screen readers.")
    caption = models.CharField(max_length=250, blank=True)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER, db_index=True)
    is_decorative = models.BooleanField(
        default=False, help_text="Purely decorative images are announced with an empty alt attribute."
    )
    original_filename = models.CharField(max_length=255, blank=True)
    mime_type = models.CharField(max_length=60, blank=True)
    size_bytes = models.PositiveIntegerField(default=0)
    width = models.PositiveIntegerField(null=True, blank=True)
    height = models.PositiveIntegerField(null=True, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.title or self.original_filename or f"Media #{self.pk}"

    @staticmethod
    def created_at_folder() -> str:
        from django.utils import timezone

        return timezone.now().strftime("%Y/%m")

    def delete(self, *args, **kwargs):
        storage, name = self.file.storage, self.file.name
        super().delete(*args, **kwargs)
        if name:
            storage.delete(name)
