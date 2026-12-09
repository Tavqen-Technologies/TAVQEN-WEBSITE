from __future__ import annotations

from django.db import transaction
from rest_framework import serializers

from apps.audit.models import AuditLog
from apps.core.serializers import GalleryItemSerializer, ModelCleanMixin, gallery_representation, sync_gallery
from apps.media_library.models import MediaAsset
from apps.media_library.serializers import MediaField, MediaPublicSerializer
from apps.products.models import Product

from .models import (
    FAQ, ImageSlot, InterfaceText, LegalPage, NavigationItem, PageContent, PageSection, SectionMedia, SectionProduct, SEOSettings, SiteSettings,
)

SAFE_LINK_PREFIXES = ("/", "#", "https://", "http://", "mailto:", "tel:")


def clean_link(value: str) -> str:
    """Buttons and links accept internal paths, #anchors, web, mailto: and tel: links only."""
    value = (value or "").strip()
    if value and not value.lower().startswith(SAFE_LINK_PREFIXES):
        raise serializers.ValidationError("Use an internal path such as /contact, an #anchor, or a full https:// link.")
    if value.startswith("//"):
        raise serializers.ValidationError("Use a full https:// link for other websites.")
    return value


class SafeLinksMixin:
    """Validates every link field listed in ``link_fields``."""

    link_fields: tuple[str, ...] = ()

    def validate(self, attrs):
        attrs = super().validate(attrs)
        errors = {}
        for name in self.link_fields:
            if name in attrs:
                try:
                    attrs[name] = clean_link(attrs[name])
                except serializers.ValidationError as exc:
                    errors[name] = exc.detail
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


def interface_text_map() -> dict[str, str]:
    return dict(InterfaceText.objects.values_list("key", "value"))


def image_slot_map() -> dict[str, dict]:
    """Chosen replacement images by slot key (slots without any image are left out)."""
    out: dict[str, dict] = {}
    for slot in ImageSlot.objects.select_related("image", "mobile_image"):
        if not (slot.image_id or slot.mobile_image_id or slot.fit or slot.position):
            continue
        out[slot.key] = {
            "image": MediaPublicSerializer(slot.image).data if slot.image_id else None,
            "mobile_image": MediaPublicSerializer(slot.mobile_image).data if slot.mobile_image_id else None,
            "fit": slot.fit,
            "position": slot.position,
        }
    return out


class SiteSettingsSerializer(ModelCleanMixin, serializers.ModelSerializer):
    default_og_image = MediaField()
    header_logo = MediaField()
    footer_logo = MediaField()
    brand_mark = MediaField()
    fallback_image = MediaField()
    # Interface wording edited in the CMS (keys -> text). Shipped with site settings so
    # the public site needs no extra request; edited through /admin/interface-text/.
    ui_text = serializers.SerializerMethodField()

    def get_ui_text(self, obj) -> dict:
        return interface_text_map()

    # Replacement images for fixed visual locations (hero illustrations, default covers...),
    # edited through /admin/image-slots/.
    image_slots = serializers.SerializerMethodField()

    def get_image_slots(self, obj) -> dict:
        return image_slot_map()
    # Registered legal name, maintained once in SEO settings (Organization data). Empty until the
    # owner enters a verified value; the public footer then shows the public brand name only.
    legal_name = serializers.SerializerMethodField()

    def get_legal_name(self, obj) -> str:
        from apps.seo.models import SEOGlobalSettings

        return SEOGlobalSettings.load().organization_legal_name

    class Meta:
        model = SiteSettings
        fields = [
            "site_name", "tagline", "description", "contact_email", "careers_email", "phone", "address",
            "social_links", "footer_text", "footer_note", "default_seo_title", "default_seo_description",
            "default_og_image", "google_site_verification", "accepting_projects", "whatsapp_number",
            "office_hours", "availability_text", "header_logo", "footer_logo", "brand_mark", "fallback_image",
            "legal_name", "ui_text", "image_slots", "updated_at",
        ]
        read_only_fields = ["updated_at", "legal_name", "ui_text", "image_slots"]


class NavigationItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = NavigationItem
        fields = [
            "id", "label", "url", "location", "group", "display_order", "is_active", "open_in_new_tab",
            "badge", "created_at", "updated_at",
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
    mobile_image = MediaField(read_only=True)
    media = serializers.SerializerMethodField()

    class Meta:
        model = PageSection
        fields = [
            "key", "layout", "eyebrow", "title", "highlight", "body", "items", "cta_label", "cta_url",
            "secondary_label", "secondary_url", "note", "image", "mobile_image", "media",
        ]

    def get_media(self, obj) -> list[dict]:
        return gallery_representation(obj.media_items.all(), self.context)


class PageContentPublicSerializer(serializers.ModelSerializer):
    sections = serializers.SerializerMethodField()
    og_image = MediaField(read_only=True)

    class Meta:
        model = PageContent
        fields = [
            "key", "title", "hero_eyebrow", "hero_title", "hero_highlight", "hero_subtitle", "hero_cta_label",
            "hero_cta_url", "hero_secondary_label", "hero_secondary_url", "seo_title", "seo_description", "og_image",
            "sections", "updated_at",
        ]

    def get_sections(self, obj) -> dict:
        return {
            s.key: PageSectionPublicSerializer(s, context=self.context).data
            for s in obj.sections.all()
            if s.is_visible
        }


class PageSectionAdminSerializer(SafeLinksMixin, serializers.ModelSerializer):
    link_fields = ("cta_url", "secondary_url")
    image = MediaField()
    mobile_image = MediaField()
    page_key = serializers.CharField(source="page.key", read_only=True)
    # Ordered product record IDs (home/featured_products). Read and written as a plain list.
    product_ids = serializers.ListField(child=serializers.IntegerField(min_value=1), required=False, max_length=24)
    # Ordered images (e.g. home hero showcase): written as [{media, caption}], read as media_items.
    media = GalleryItemSerializer(many=True, required=False, write_only=True)
    media_items = serializers.SerializerMethodField()

    class Meta:
        model = PageSection
        fields = [
            "id", "page", "page_key", "key", "layout", "eyebrow", "title", "highlight", "body", "items", "product_ids",
            "cta_label", "cta_url", "secondary_label", "secondary_url", "note", "image", "mobile_image", "media",
            "media_items", "display_order", "is_visible", "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def get_media_items(self, obj) -> list[dict]:
        return gallery_representation(obj.media_items.select_related("media"), self.context)

    def validate_key(self, value):
        page = self.initial_data.get("page") if self.instance is None else self.instance.page_id
        qs = PageSection.objects.filter(page_id=page, key=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("This page already has a section with this key.")
        return value

    def validate_items(self, value):
        if not isinstance(value, list) or not all(isinstance(i, dict) for i in value):
            raise serializers.ValidationError('Items must be a list of {"title", "description"} objects.')
        if len(value) > 60:
            raise serializers.ValidationError("A section can hold at most 60 items.")
        for i, item in enumerate(value, 1):
            if "url" in item and isinstance(item["url"], str):
                try:
                    item["url"] = clean_link(item["url"])
                except serializers.ValidationError as exc:
                    raise serializers.ValidationError(f"Item {i}: {exc.detail[0]}") from exc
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
        media = validated_data.pop("media", None)
        with transaction.atomic():
            section = super().create(validated_data)
            if product_ids is not None:
                set_section_products(section, product_ids)
            if media is not None:
                sync_gallery(section.media_items, SectionMedia, "section", section, media)
        return section

    def update(self, instance, validated_data):
        product_ids = validated_data.pop("product_ids", None)
        media = validated_data.pop("media", None)
        with transaction.atomic():
            section = super().update(instance, validated_data)
            if product_ids is not None:
                set_section_products(section, product_ids)
            if media is not None:
                sync_gallery(section.media_items, SectionMedia, "section", section, media)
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


class PageContentAdminSerializer(SafeLinksMixin, serializers.ModelSerializer):
    link_fields = ("hero_cta_url", "hero_secondary_url")
    og_image = MediaField()
    section_count = serializers.SerializerMethodField()

    class Meta:
        model = PageContent
        fields = [
            "id", "key", "title", "hero_eyebrow", "hero_title", "hero_highlight", "hero_subtitle", "hero_cta_label",
            "hero_cta_url", "hero_secondary_label", "hero_secondary_url", "og_image", "seo_title",
            "seo_description", "status", "display_order", "published_at", "section_count",
            "created_at", "updated_at",
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]

    def get_section_count(self, obj) -> int:
        return obj.sections.count()


class InterfaceTextSerializer(serializers.Serializer):
    """Bulk edit: ``{"values": {key: text}}``. Blank text restores the default wording."""

    KEY_PATTERN = r"^[a-z0-9][a-z0-9_.-]{1,119}$"
    values = serializers.DictField(child=serializers.CharField(allow_blank=True, max_length=2000, trim_whitespace=False))

    def validate_values(self, value):
        import re

        if len(value) > 2000:
            raise serializers.ValidationError("Too many entries in one save.")
        bad = [k for k in value if not re.match(self.KEY_PATTERN, k)]
        if bad:
            raise serializers.ValidationError(f"Invalid key(s): {', '.join(bad[:5])}.")
        return value


class ImageSlotSerializer(serializers.Serializer):
    """Set one slot: {"key", "image", "mobile_image"} (media ids). Both empty restores the default."""

    KEY_PATTERN = r"^[a-z0-9][a-z0-9_.-]{1,79}$"
    key = serializers.RegexField(KEY_PATTERN, max_length=80)
    image = serializers.PrimaryKeyRelatedField(queryset=MediaAsset.objects.all(), allow_null=True, required=False)
    mobile_image = serializers.PrimaryKeyRelatedField(queryset=MediaAsset.objects.all(), allow_null=True, required=False)
    fit = serializers.ChoiceField(choices=ImageSlot.Fit.choices, allow_blank=True, required=False, default="")
    position = serializers.RegexField(
        r"^(center|top|bottom|left|right|(100|[1-9]?[0-9])% (100|[1-9]?[0-9])%)$", allow_blank=True, required=False, default="",
        error_messages={"invalid": "Use centre, top, bottom, left, right or a focal point such as 30%% 70%%."},
    )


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
