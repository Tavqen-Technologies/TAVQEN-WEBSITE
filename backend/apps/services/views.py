from __future__ import annotations

from apps.core.viewsets import CmsModelViewSet, PublicReadOnlyViewSet

from .models import Service
from .serializers import ServiceAdminSerializer, ServicePublicSerializer


class PublicServiceViewSet(PublicReadOnlyViewSet):
    queryset = Service.objects.select_related("image").prefetch_related(
        "related_projects__category", "related_projects__cover", "related_services"
    )
    serializer_class = ServicePublicSerializer
    pagination_class = None
    search_fields = ["title", "summary", "description"]


class ServiceAdminViewSet(CmsModelViewSet):
    permission_resource = "services"
    queryset = Service.objects.select_related("image").prefetch_related("related_projects", "related_services")
    serializer_class = ServiceAdminSerializer
    filterset_fields = ["status", "icon"]
    search_fields = ["title", "summary"]
    ordering_fields = ["display_order", "title", "created_at", "updated_at", "status"]
    resource_name = "services"
