from __future__ import annotations

from django.db.models import Count, Q
from rest_framework import viewsets

from apps.core.models import PublicationStatus
from apps.core.viewsets import CmsModelViewSet, PublicReadOnlyViewSet

from .models import CaseStudy, Project, ProjectCategory
from .serializers import (
    CaseStudyAdminSerializer,
    ProjectAdminSerializer,
    ProjectCategorySerializer,
    ProjectDetailSerializer,
    ProjectListSerializer,
)


class PublicProjectViewSet(PublicReadOnlyViewSet):
    queryset = Project.objects.select_related("category", "cover").order_by("display_order", "-created_at")
    filterset_fields = {"kind": ["exact"], "progress": ["exact"], "category__slug": ["exact"], "is_featured": ["exact"]}
    search_fields = ["title", "summary", "description", "technologies"]
    ordering_fields = ["display_order", "year", "published_at", "title"]

    def get_serializer_class(self):
        return ProjectDetailSerializer if self.action == "retrieve" else ProjectListSerializer

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["preview"] = self.action == "retrieve" and self.is_preview()
        return ctx


class PublicProjectCategoryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ProjectCategorySerializer
    pagination_class = None
    lookup_field = "slug"

    def get_queryset(self):
        return ProjectCategory.objects.annotate(
            project_count=Count("projects", filter=Q(projects__status=PublicationStatus.PUBLISHED))
        )


class ProjectAdminViewSet(CmsModelViewSet):
    permission_resource = "projects"
    queryset = Project.objects.select_related("category", "cover").prefetch_related("gallery__media")
    serializer_class = ProjectAdminSerializer
    filterset_fields = ["status", "kind", "progress", "category", "is_featured"]
    search_fields = ["title", "summary", "client_name"]
    ordering_fields = ["display_order", "title", "created_at", "updated_at", "status"]
    resource_name = "projects"


class ProjectCategoryAdminViewSet(CmsModelViewSet):
    permission_resource = "project_categories"
    queryset = ProjectCategory.objects.annotate(project_count=Count("projects"))
    serializer_class = ProjectCategorySerializer
    search_fields = ["name"]
    resource_name = "project-categories"
    has_publication = False


class CaseStudyAdminViewSet(CmsModelViewSet):
    permission_resource = "projects"
    queryset = CaseStudy.objects.select_related("project")
    serializer_class = CaseStudyAdminSerializer
    filterset_fields = ["status", "project"]
    search_fields = ["title", "project__title"]
    resource_name = "case-studies"
