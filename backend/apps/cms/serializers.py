from __future__ import annotations

from rest_framework import serializers

from apps.audit.models import AuditLog
from apps.core.serializers import ModelCleanMixin
from apps.media_library.serializers import MediaField

from .models import FAQ, LegalPage, NavigationItem, PageContent, PageSection, SEOSettings, SiteSettings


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

    class Meta:
        model = PageSection
        fields = [
            "id", "page", "page_key", "key", "eyebrow", "title", "body", "items", "cta_label", "cta_url",
            "image", "display_order", "is_visible", "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def validate_items(self, value):
        if not isinstance(value, list) or not all(isinstance(i, dict) for i in value):
            raise serializers.ValidationError('Items must be a list of {"title", "description"} objects.')
        return value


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
