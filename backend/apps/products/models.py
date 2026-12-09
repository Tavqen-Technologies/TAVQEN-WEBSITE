from __future__ import annotations

from django.db import models

from apps.core.models import PublishableModel, SeoFieldsMixin, SluggedMixin, TimeStampedModel
from apps.core.validators import validate_feature_list, validate_link_list, validate_string_list, validate_value_label_list
from apps.media_library.models import MediaAsset


class ProductCategory(SluggedMixin, TimeStampedModel):
    slug_source = "name"
    name = models.CharField(max_length=80, unique=True)
    description = models.TextField(blank=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name_plural = "product categories"

    def __str__(self) -> str:
        return self.name


class Product(SluggedMixin, PublishableModel, SeoFieldsMixin):
    class Lifecycle(models.TextChoices):
        IN_DEVELOPMENT = "in_development", "In Development"
        COMING_SOON = "coming_soon", "Coming Soon"
        AVAILABLE = "available", "Available"
        DISCONTINUED = "discontinued", "Discontinued"

    slug_source = "name"
    name = models.CharField(max_length=120)
    tagline = models.CharField(max_length=200, blank=True)
    summary = models.CharField(max_length=320, blank=True)
    description = models.TextField(blank=True)
    category = models.ForeignKey(
        ProductCategory, null=True, blank=True, on_delete=models.SET_NULL, related_name="products"
    )
    lifecycle = models.CharField(
        max_length=16, choices=Lifecycle.choices, default=Lifecycle.IN_DEVELOPMENT, db_index=True
    )
    platforms = models.JSONField(default=list, blank=True, validators=[validate_string_list])
    features = models.JSONField(default=list, blank=True, validators=[validate_feature_list])
    download_links = models.JSONField(
        default=list,
        blank=True,
        validators=[validate_link_list],
        help_text='[{"platform": "Windows", "label": "Download", "url": "https://...", "verified": true}] '
        "- only links marked verified are shown publicly.",
    )
    website_url = models.URLField(blank=True)
    current_version = models.CharField(max_length=40, blank=True)
    logo = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cover = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    accent_color = models.CharField(max_length=7, blank=True, help_text="#RRGGBB used for the product's visuals.")
    is_featured = models.BooleanField(default=False, db_index=True)
    related_products = models.ManyToManyField("self", blank=True, symmetrical=True)
    stats = models.JSONField(
        default=list, blank=True, validators=[validate_value_label_list],
        help_text="Up to 3 short verified facts shown on the product page, e.g. Android / Platform.",
    )

    class Meta(PublishableModel.Meta):
        indexes = [models.Index(fields=["status", "is_featured", "display_order"])]

    def __str__(self) -> str:
        return self.name

    @property
    def verified_downloads(self) -> list[dict]:
        if self.lifecycle != self.Lifecycle.AVAILABLE:
            return []
        return [d for d in (self.download_links or []) if d.get("verified") is True and d.get("url")]


class ProductScreenshot(TimeStampedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="screenshots")
    media = models.ForeignKey(MediaAsset, on_delete=models.CASCADE, related_name="+")
    caption = models.CharField(max_length=240, blank=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]
        constraints = [models.UniqueConstraint(fields=["product", "media"], name="unique_product_screenshot")]


class ProductUpdate(PublishableModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="updates")
    title = models.CharField(max_length=160)
    version = models.CharField(max_length=40, blank=True)
    body = models.TextField(blank=True)
    released_on = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["-released_on", "-created_at"]

    def __str__(self) -> str:
        return f"{self.product.name}: {self.title}"
