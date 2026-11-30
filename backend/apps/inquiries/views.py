from __future__ import annotations

from django.conf import settings
from django.db import transaction
from rest_framework import mixins, status, viewsets
from rest_framework.response import Response

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.cms.models import SiteSettings
from apps.core.access import ResourcePermission
from apps.core.throttles import SubmissionThrottle
from apps.core.utils import client_ip, notify
from apps.crm.services import create_lead_for_new_inquiry

from .models import ProjectInquiry
from .serializers import InquiryAdminSerializer, InquiryCreateSerializer


class InquiryCreateView(mixins.CreateModelMixin, viewsets.GenericViewSet):
    """POST /api/v1/inquiries/ - contact & project inquiry form."""

    serializer_class = InquiryCreateSerializer
    throttle_classes = [SubmissionThrottle]
    authentication_classes = []

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        source_context = serializer.validated_data.pop("source_context", "")
        if serializer.validated_data.pop("website", ""):
            return Response({"ok": True}, status=status.HTTP_201_CREATED)
        with transaction.atomic():
            inquiry = serializer.save(
                ip_address=client_ip(request), user_agent=request.META.get("HTTP_USER_AGENT", "")[:300]
            )
            # CRM lead in a savepoint; never raises, so the inquiry is kept even if this fails.
            lead = create_lead_for_new_inquiry(inquiry, request=request, source_context=source_context)
            transaction.on_commit(lambda: _notify_inquiry(inquiry, lead))
        return Response({"ok": True, "reference": f"INQ-{inquiry.pk:05d}"}, status=status.HTTP_201_CREATED)


def _notify_inquiry(inq: ProjectInquiry, lead=None) -> None:
    site = SiteSettings.load()
    team = settings.NOTIFY_EMAILS or ([site.contact_email] if site.contact_email else [])
    notify(
        f"New {inq.get_inquiry_type_display().lower()}: {inq.name}",
        f"Type: {inq.get_inquiry_type_display()}\nName: {inq.name}\nEmail: {inq.email}\n"
        f"Company: {inq.company or '-'}\nProject type: {inq.get_project_type_display() or '-'}\n"
        f"Budget: {inq.budget_range or '-'}\nTimeline: {inq.timeline or '-'}\n\n{inq.description}\n\n"
        f"Open in the CMS: {settings.SITE_URL}/admin/inquiries/{inq.pk}\n"
        + (f"CRM lead {lead.lead_number}: {settings.SITE_URL}/admin/crm/leads/{lead.pk}\n" if lead else ""),
        team,
    )
    notify(
        f"Thanks for contacting {site.site_name}",
        f"Hi {inq.name},\n\nThank you for reaching out. We've received your message and a member of "
        f"our team will reply to you.\n\n- {site.site_name}",
        [inq.email],
    )


class InquiryAdminViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """Confidential: needs the inquiries.* permissions (administrators by default)."""

    queryset = ProjectInquiry.objects.all()
    serializer_class = InquiryAdminSerializer
    permission_classes = [ResourcePermission]
    permission_resource = "inquiries"
    filterset_fields = ["status", "inquiry_type", "project_type"]
    search_fields = ["name", "email", "company", "description"]
    ordering_fields = ["created_at", "status", "name"]

    def perform_update(self, serializer):
        obj = serializer.save()
        record(self.request, AuditLog.Action.UPDATE, "inquiries", obj, {k: str(v) for k, v in serializer.validated_data.items()})

    def perform_destroy(self, instance):
        record(self.request, AuditLog.Action.DELETE, "inquiries", instance)
        instance.delete()
