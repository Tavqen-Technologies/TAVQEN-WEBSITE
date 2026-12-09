from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.core.viewsets import CmsModelViewSet

from .models import MediaAsset
from .serializers import MediaAdminSerializer
from .usage import media_usage, usage_for


class MediaAdminViewSet(CmsModelViewSet):
    permission_resource = "media"
    queryset = MediaAsset.objects.all()
    serializer_class = MediaAdminSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    search_fields = ["title", "alt_text", "original_filename", "caption"]
    ordering_fields = ["created_at", "size_bytes", "title"]
    resource_name = "media"
    has_publication = False

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        # One scan per list request gives every card its "used in N places" count.
        if self.action == "list":
            ctx["media_usage"] = media_usage()
        return ctx

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == "list" and self.request.query_params.get("unused") in {"1", "true"}:
            qs = qs.exclude(pk__in=list(media_usage().keys()))
        category = self.request.query_params.get("category")
        if self.action == "list" and category in MediaAsset.Category.values:
            qs = qs.filter(category=category)
        return qs

    def perform_create(self, serializer):
        with transaction.atomic():
            obj = serializer.save(uploaded_by=self.request.user)
            record(self.request, AuditLog.Action.CREATE, "media", obj)

    @extend_schema(request=None)
    @action(detail=True, methods=["get"])
    def usage(self, request, pk=None):
        """Every place this image is referenced (pages, products, projects, settings, SEO…)."""
        obj = self.get_object()
        return Response({"id": obj.pk, "usage": usage_for(obj.pk)})

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        used = usage_for(obj.pk)
        if used:
            # Deleting would leave broken or silently missing images: replace or remove it there first.
            return Response(
                {
                    "detail": f"This image is still used in {len(used)} place{'s' if len(used) != 1 else ''}. "
                    "Remove or replace it there first, or replace the file here to update every place at once.",
                    "usage": used,
                },
                status=status.HTTP_409_CONFLICT,
            )
        return super().destroy(request, *args, **kwargs)
