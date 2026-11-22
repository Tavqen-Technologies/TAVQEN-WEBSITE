"""Shared abstract models used by every content app."""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class PublicationStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    PUBLISHED = "published", "Published"
    ARCHIVED = "archived", "Archived"


class PublishableQuerySet(models.QuerySet):
    def published(self):
        return self.filter(status=PublicationStatus.PUBLISHED)


class PublishableModel(TimeStampedModel):
    """Content with a Draft -> Published -> Archived workflow and ordering."""

    status = models.CharField(
        max_length=12,
        choices=PublicationStatus.choices,
        default=PublicationStatus.DRAFT,
        db_index=True,
    )
    published_at = models.DateTimeField(null=True, blank=True)
    display_order = models.PositiveIntegerField(default=0, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    objects = PublishableQuerySet.as_manager()

    class Meta:
        abstract = True
        ordering = ["display_order", "-created_at"]

    @property
    def is_published(self) -> bool:
        return self.status == PublicationStatus.PUBLISHED

    def save(self, *args, **kwargs):
        if self.status == PublicationStatus.PUBLISHED and self.published_at is None:
            self.published_at = timezone.now()
        super().save(*args, **kwargs)


class SluggedMixin(models.Model):
    """Unique slug auto-generated from ``slug_source`` when left blank."""

    slug = models.SlugField(max_length=140, unique=True, blank=True)
    slug_source = "title"

    class Meta:
        abstract = True

    def _unique_slug(self, base: str) -> str:
        base = (slugify(base) or "item")[:120]
        candidate, n = base, 2
        qs = type(self)._default_manager.all()
        if self.pk:
            qs = qs.exclude(pk=self.pk)
        while qs.filter(slug=candidate).exists():
            candidate = f"{base}-{n}"
            n += 1
        return candidate

    def save(self, *args, **kwargs):
        source = self.slug or str(getattr(self, self.slug_source, "") or "")
        if not self.slug:
            self.slug = self._unique_slug(source)
        else:
            self.slug = slugify(self.slug)[:140] or self._unique_slug("item")
        super().save(*args, **kwargs)


class SeoFieldsMixin(models.Model):
    seo_title = models.CharField(max_length=70, blank=True)
    seo_description = models.CharField(max_length=180, blank=True)

    class Meta:
        abstract = True
