from __future__ import annotations

from django.db import transaction
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.core.viewsets import CmsModelViewSet

from .models import MediaAsset
from .serializers import MediaAdminSerializer


class MediaAdminViewSet(CmsModelViewSet):
    permission_resource = "media"
    queryset = MediaAsset.objects.all()
    serializer_class = MediaAdminSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    search_fields = ["title", "alt_text", "original_filename", "caption"]
    ordering_fields = ["created_at", "size_bytes", "title"]
    resource_name = "media"
    has_publication = False

    def perform_create(self, serializer):
        with transaction.atomic():
            obj = serializer.save(uploaded_by=self.request.user)
            record(self.request, AuditLog.Action.CREATE, "media", obj)
