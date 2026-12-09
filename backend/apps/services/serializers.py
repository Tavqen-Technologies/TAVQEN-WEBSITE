from __future__ import annotations

from rest_framework import serializers

from apps.core.serializers import ModelCleanMixin
from apps.media_library.serializers import MediaField
from apps.projects.models import Project
from apps.projects.serializers import ProjectListSerializer

from .models import Service

DETAIL_FIELDS = [
    "short_title", "badge", "tagline", "overview", "challenge", "solution", "timeline", "engagement_model",
    "cta_label", "features", "metrics", "process", "visual_type",
]


class ServiceRefSerializer(serializers.ModelSerializer):
    """Compact service reference for switchers and related-service cards."""

    class Meta:
        model = Service
        fields = ["id", "slug", "title", "short_title", "badge", "tagline", "summary", "icon", "display_order"]


class ServicePublicSerializer(serializers.ModelSerializer):
    image = MediaField(read_only=True)
    related_projects = serializers.SerializerMethodField()
    related_services = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = [
            "id", "slug", "title", "summary", "description", "icon", "image", "technologies",
            "deliverables", "related_projects", "related_services", "display_order", "status", *DETAIL_FIELDS,
        ]

    def get_related_projects(self, obj) -> list[dict]:
        projects = [p for p in obj.related_projects.all() if p.is_published]
        return ProjectListSerializer(projects[:4], many=True, context=self.context).data

    def get_related_services(self, obj) -> list[dict]:
        related = [s for s in obj.related_services.all() if s.is_published and s.pk != obj.pk]
        return ServiceRefSerializer(related[:3], many=True, context=self.context).data


class ServiceAdminSerializer(ModelCleanMixin, serializers.ModelSerializer):
    image = MediaField()
    related_projects = serializers.PrimaryKeyRelatedField(queryset=Project.objects.all(), many=True, required=False)
    related_services = serializers.PrimaryKeyRelatedField(queryset=Service.objects.all(), many=True, required=False)

    class Meta:
        model = Service
        fields = [
            "id", "title", "slug", "summary", "description", "icon", "image", "technologies",
            "deliverables", "related_projects", "related_services", "status", "display_order", "published_at",
            "seo_title", "seo_description", "created_at", "updated_at", *DETAIL_FIELDS,
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}

    def validate_related_services(self, value):
        if self.instance is not None:
            value = [s for s in value if s.pk != self.instance.pk]
        return value[:6]
