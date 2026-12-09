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

from .models import CaseStudy, Project, ProjectCategory, ProjectImage


class ProjectCategorySerializer(ModelCleanMixin, serializers.ModelSerializer):
    project_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = ProjectCategory
        fields = ["id", "name", "slug", "description", "display_order", "project_count", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}


class ProjectListSerializer(serializers.ModelSerializer):
    category = CategoryRefSerializer(read_only=True)
    cover = MediaField(read_only=True)
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    progress_label = serializers.CharField(source="get_progress_display", read_only=True)

    class Meta:
        model = Project
        fields = [
            "id", "slug", "title", "summary", "kind", "kind_label", "progress", "progress_label",
            "category", "year", "technologies", "cover", "is_featured", "short_title", "accent_color",
        ]


class PublicCaseStudySerializer(serializers.ModelSerializer):
    class Meta:
        model = CaseStudy
        fields = ["title", "overview", "sections"]


class ProjectDetailSerializer(ProjectListSerializer):
    gallery = serializers.SerializerMethodField()
    case_study = serializers.SerializerMethodField()
    services = serializers.SerializerMethodField()
    related = serializers.SerializerMethodField()

    class Meta(ProjectListSerializer.Meta):
        fields = ProjectListSerializer.Meta.fields + [
            "description", "client_name", "challenge", "solution", "results", "impact", "stats", "live_url",
            "repository_url", "gallery", "case_study", "services", "related", "seo_title",
            "seo_description", "status",
        ]

    def get_gallery(self, obj) -> list[dict]:
        return gallery_representation(obj.gallery.select_related("media"), self.context)

    def get_case_study(self, obj) -> dict | None:
        cs = getattr(obj, "case_study", None)
        if cs is None:
            return None
        preview = self.context.get("preview", False)
        if not cs.is_published and not preview:
            return None
        return PublicCaseStudySerializer(cs).data

    def get_services(self, obj) -> list[dict]:
        return [{"title": s.title, "slug": s.slug} for s in obj.services.published()]

    def get_related(self, obj) -> list[dict]:
        qs = Project.objects.published().exclude(pk=obj.pk).select_related("category", "cover")
        if obj.category_id:
            qs = qs.filter(category_id=obj.category_id)
        return ProjectListSerializer(qs[:3], many=True, context=self.context).data


class ProjectAdminSerializer(ModelCleanMixin, serializers.ModelSerializer):
    cover = MediaField()
    category = serializers.PrimaryKeyRelatedField(
        queryset=ProjectCategory.objects.all(), allow_null=True, required=False
    )
    gallery = GalleryItemSerializer(many=True, required=False, write_only=True)
    gallery_items = serializers.SerializerMethodField()
    category_name = serializers.CharField(source="category.name", read_only=True, default="")

    class Meta:
        model = Project
        fields = [
            "id", "title", "slug", "summary", "description", "kind", "progress", "category",
            "category_name", "client_name", "year", "technologies", "challenge", "solution",
            "results", "impact", "stats", "short_title", "accent_color", "live_url", "repository_url", "cover", "is_featured", "gallery",
            "gallery_items", "status", "display_order", "published_at", "seo_title",
            "seo_description", "created_at", "updated_at",
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}

    def get_gallery_items(self, obj) -> list[dict]:
        return gallery_representation(obj.gallery.select_related("media"), self.context)

    def validate_accent_color(self, value):
        if value and not re.match(r"^#[0-9a-fA-F]{6}$", value):
            raise serializers.ValidationError("Use a #RRGGBB colour.")
        return value

    def validate_slug(self, value):
        return value

    @transaction.atomic
    def create(self, validated_data):
        gallery = validated_data.pop("gallery", None)
        obj = super().create(validated_data)
        if gallery is not None:
            sync_gallery(obj.gallery, ProjectImage, "project", obj, gallery)
        return obj

    @transaction.atomic
    def update(self, instance, validated_data):
        gallery = validated_data.pop("gallery", None)
        obj = super().update(instance, validated_data)
        if gallery is not None:
            sync_gallery(obj.gallery, ProjectImage, "project", obj, gallery)
        return obj


class CaseStudyAdminSerializer(ModelCleanMixin, serializers.ModelSerializer):
    project_title = serializers.CharField(source="project.title", read_only=True)

    class Meta:
        model = CaseStudy
        fields = [
            "id", "project", "project_title", "title", "overview", "sections", "status",
            "display_order", "published_at", "created_at", "updated_at",
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]
