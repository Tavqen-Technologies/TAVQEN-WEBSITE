from __future__ import annotations

import re

from django.db import transaction
from rest_framework import serializers

from apps.core.serializers import (
    CategoryRefSerializer,
    GalleryItemSerializer,
    ModelCleanMixin,
    gallery_representation,
    sync_gallery,
)
from apps.media_library.serializers import MediaField

from .models import Product, ProductCategory, ProductScreenshot, ProductUpdate


class ProductCategorySerializer(ModelCleanMixin, serializers.ModelSerializer):
    product_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = ProductCategory
        fields = ["id", "name", "slug", "description", "display_order", "product_count", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}


class ProductListSerializer(serializers.ModelSerializer):
    category = CategoryRefSerializer(read_only=True)
    logo = MediaField(read_only=True)
    cover = MediaField(read_only=True)
    lifecycle_label = serializers.CharField(source="get_lifecycle_display", read_only=True)
    # First screenshots for gallery rows on listing pages (redesign); the detail view returns all.
    preview_screenshots = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id", "slug", "name", "tagline", "summary", "category", "lifecycle", "lifecycle_label",
            "platforms", "logo", "cover", "accent_color", "is_featured", "preview_screenshots",
        ]

    def get_preview_screenshots(self, obj) -> list[dict]:
        return gallery_representation(list(obj.screenshots.all())[:8], self.context)


class ProductUpdatePublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductUpdate
        fields = ["id", "title", "version", "body", "released_on"]


class ProductDetailSerializer(ProductListSerializer):
    screenshots = serializers.SerializerMethodField()
    downloads = serializers.SerializerMethodField()
    updates = serializers.SerializerMethodField()
    related = serializers.SerializerMethodField()

    class Meta(ProductListSerializer.Meta):
        fields = ProductListSerializer.Meta.fields + [
            "description", "features", "website_url", "current_version", "screenshots",
            "downloads", "updates", "related", "stats", "seo_title", "seo_description", "status",
        ]

    def get_screenshots(self, obj) -> list[dict]:
        return gallery_representation(obj.screenshots.select_related("media"), self.context)

    def get_downloads(self, obj) -> list[dict]:
        # Only verified URLs for products marked Available are ever exposed.
        return [
            {"platform": d.get("platform", ""), "label": d.get("label") or "Download", "url": d["url"]}
            for d in obj.verified_downloads
        ]

    def get_updates(self, obj) -> list[dict]:
        return ProductUpdatePublicSerializer(obj.updates.published()[:10], many=True).data

    def get_related(self, obj) -> list[dict]:
        qs = obj.related_products.published().select_related("category", "logo", "cover")
        return ProductListSerializer(qs[:3], many=True, context=self.context).data


HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


class ProductAdminSerializer(ModelCleanMixin, serializers.ModelSerializer):
    logo = MediaField()
    cover = MediaField()
    category = serializers.PrimaryKeyRelatedField(
        queryset=ProductCategory.objects.all(), allow_null=True, required=False
    )
    category_name = serializers.CharField(source="category.name", read_only=True, default="")
    related_products = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.all(), many=True, required=False
    )
    screenshots = GalleryItemSerializer(many=True, required=False, write_only=True)
    screenshot_items = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id", "name", "slug", "tagline", "summary", "description", "category", "category_name",
            "lifecycle", "platforms", "features", "download_links", "website_url", "current_version",
            "logo", "cover", "accent_color", "is_featured", "related_products", "stats", "screenshots",
            "screenshot_items", "status", "display_order", "published_at", "seo_title",
            "seo_description", "created_at", "updated_at",
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}

    def get_screenshot_items(self, obj) -> list[dict]:
        return gallery_representation(obj.screenshots.select_related("media"), self.context)

    def validate_accent_color(self, value):
        if value and not HEX.match(value):
            raise serializers.ValidationError("Use a #RRGGBB colour.")
        return value

    def validate_related_products(self, value):
        if self.instance is not None:
            value = [p for p in value if p.pk != self.instance.pk]
        return value

    @transaction.atomic
    def create(self, validated_data):
        shots = validated_data.pop("screenshots", None)
        obj = super().create(validated_data)
        if shots is not None:
            sync_gallery(obj.screenshots, ProductScreenshot, "product", obj, shots)
        return obj

    @transaction.atomic
    def update(self, instance, validated_data):
        shots = validated_data.pop("screenshots", None)
        obj = super().update(instance, validated_data)
        if shots is not None:
            sync_gallery(obj.screenshots, ProductScreenshot, "product", obj, shots)
        return obj


class ProductUpdateAdminSerializer(ModelCleanMixin, serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = ProductUpdate
        fields = [
            "id", "product", "product_name", "title", "version", "body", "released_on", "status",
            "display_order", "published_at", "created_at", "updated_at",
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]
