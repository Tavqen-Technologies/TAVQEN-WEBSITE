from __future__ import annotations

from django.db import transaction
from rest_framework import serializers

from apps.audit.models import AuditLog
from apps.core.serializers import ModelCleanMixin
from apps.media_library.serializers import MediaField
from apps.products.models import Product

from .models import FAQ, LegalPage, NavigationItem, PageContent, PageSection, SectionProduct, SEOSettings, SiteSettings


class SiteSettingsSerializer(ModelCleanMixin, serializers.ModelSerializer):
    default_og_image = MediaField()

    class Meta:
        model = SiteSettings
        fields = [
            "site_name", "tagline", "description", "contact_email", "careers_email", "phone", "address",
            "social_links", "footer_text", "footer_note", "default_seo_title", "default_seo_description",
            "default_og_image", "google_site_verification", "accepting_projects", "updated_at",
        ]
        read_only_fields = ["updated_at"]


class NavigationItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = NavigationItem
        fields = [
            "id", "label", "url", "location", "group", "display_order", "is_active", "open_in_new_tab",
            "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def validate_url(self, value):
        value = value.strip()
        if not (value.startswith("/") or value.startswith("https://") or value.startswith("http://") or value.startswith("mailto:")):
            raise serializers.ValidationError("Use an internal path starting with / or a full URL.")
        if value.lower().startswith("javascript:"):
            raise serializers.ValidationError("Invalid URL.")
        return value


class PageSectionPublicSerializer(serializers.ModelSerializer):
    image = MediaField(read_only=True)

    class Meta:
        model = PageSection
        fields = ["key", "eyebrow", "title", "body", "items", "cta_label", "cta_url", "image"]


class PageContentPublicSerializer(serializers.ModelSerializer):
    sections = serializers.SerializerMethodField()
    og_image = MediaField(read_only=True)

    class Meta:
        model = PageContent
        fields = [
            "key", "title", "hero_eyebrow", "hero_title", "hero_subtitle", "hero_cta_label", "hero_cta_url",
            "hero_secondary_label", "hero_secondary_url", "seo_title", "seo_description", "og_image",
            "sections", "updated_at",
        ]

    def get_sections(self, obj) -> dict:
        return {
            s.key: PageSectionPublicSerializer(s, context=self.context).data
            for s in obj.sections.all()
            if s.is_visible
        }


class PageSectionAdminSerializer(serializers.ModelSerializer):
    image = MediaField()
    page_key = serializers.CharField(source="page.key", read_only=True)
    # Ordered product record IDs (home/featured_products). Read and written as a plain list.
    product_ids = serializers.ListField(child=serializers.IntegerField(min_value=1), required=False, max_length=24)

    class Meta:
        model = PageSection
        fields = [
            "id", "page", "page_key", "key", "eyebrow", "title", "body", "items", "product_ids", "cta_label",
            "cta_url", "image", "display_order", "is_visible", "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def validate_items(self, value):
        if not isinstance(value, list) or not all(isinstance(i, dict) for i in value):
            raise serializers.ValidationError('Items must be a list of {"title", "description"} objects.')
        return value

    def validate_product_ids(self, value):
        ids = list(dict.fromkeys(value))  # drop duplicates, keep order
        found = set(Product.objects.filter(pk__in=ids).values_list("pk", flat=True))
        missing = [i for i in ids if i not in found]
        if missing:
            raise serializers.ValidationError(f"Unknown product id(s): {', '.join(map(str, missing))}.")
        return ids

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["product_ids"] = instance.ordered_product_ids()
        return data

    def create(self, validated_data):
        product_ids = validated_data.pop("product_ids", None)
        with transaction.atomic():
            section = super().create(validated_data)
            if product_ids is not None:
                set_section_products(section, product_ids)
        return section

    def update(self, instance, validated_data):
        product_ids = validated_data.pop("product_ids", None)
        with transaction.atomic():
            section = super().update(instance, validated_data)
            if product_ids is not None:
                set_section_products(section, product_ids)
        return section


FEATURED_PRODUCTS = ("home", "featured_products")


def set_section_products(section: PageSection, product_ids: list[int]) -> None:
    """Replace a section's product selection, preserving the given order."""
    SectionProduct.objects.filter(section=section).delete()
    SectionProduct.objects.bulk_create(
        [SectionProduct(section=section, product_id=pid, position=i) for i, pid in enumerate(product_ids)]
    )
    # Keep Product.is_featured (list column, public ?is_featured filter) in step with
    # the home page selection, so there is one notion of "featured", managed here.
    if (section.page.key, section.key) == FEATURED_PRODUCTS:
        Product.objects.filter(pk__in=product_ids).exclude(is_featured=True).update(is_featured=True)
        Product.objects.exclude(pk__in=product_ids).filter(is_featured=True).update(is_featured=False)


class PageContentAdminSerializer(serializers.ModelSerializer):
    og_image = MediaField()
    section_count = serializers.SerializerMethodField()

    class Meta:
        model = PageContent
        fields = [
            "id", "key", "title", "hero_eyebrow", "hero_title", "hero_subtitle", "hero_cta_label",
            "hero_cta_url", "hero_secondary_label", "hero_secondary_url", "og_image", "seo_title",
            "seo_description", "status", "display_order", "published_at", "section_count",
            "created_at", "updated_at",
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]

    def get_section_count(self, obj) -> int:
        return obj.sections.count()


class FAQPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = FAQ
        fields = ["id", "question", "answer", "category"]


class FAQAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = FAQ
        fields = ["id", "question", "answer", "category", "status", "display_order", "published_at", "created_at", "updated_at"]
        read_only_fields = ["published_at", "created_at", "updated_at"]


class LegalPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = LegalPage
        fields = ["slug", "title", "body", "effective_date", "seo_title", "seo_description", "updated_at"]


class LegalAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = LegalPage
        fields = [
            "id", "title", "slug", "body", "effective_date", "seo_title", "seo_description", "status",
            "display_order", "published_at", "created_at", "updated_at",
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}


class SEOSettingsSerializer(serializers.ModelSerializer):
    og_image = MediaField()

    class Meta:
        model = SEOSettings
        fields = ["id", "path", "title", "description", "canonical_url", "og_image", "noindex", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    def validate_path(self, value):
        p = "/" + value.strip().lstrip("/")
        p = p.rstrip("/") or "/"
        qs = SEOSettings.objects.filter(path=p)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("An override for this path already exists.")
        return p


class AuditLogSerializer(serializers.ModelSerializer):
    action_label = serializers.CharField(source="get_action_display", read_only=True)

    class Meta:
        model = AuditLog
        fields = ["id", "actor_email", "action", "action_label", "resource", "object_id", "object_repr", "changes", "ip_address", "created_at"]
