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
from apps.core.utils import client_ip
from apps.mailer import service as mailer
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


def _service_labels(inq: ProjectInquiry) -> list[str]:
    labels = dict(ProjectInquiry.ProjectType.choices)
    return [labels.get(s, s) for s in (inq.services or [])]


def _notify_inquiry(inq: ProjectInquiry, lead=None) -> None:
    """Team alert + customer confirmation. Each is sent at most once per inquiry."""
    site = SiteSettings.load()
    team = settings.NOTIFY_EMAILS or ([site.contact_email] if site.contact_email else [])
    reference = f"INQ-{inq.pk:05d}"
    kind_label = inq.get_inquiry_type_display()
    services = ", ".join(_service_labels(inq))
    rows = [("Reference", reference), ("Type", kind_label), ("Name", inq.name), ("Email", inq.email), ("Company", inq.company or "-"),
            ("Project type", inq.get_project_type_display() or "-"), ("Services", services or "-"),
            ("Budget", inq.budget_range or "-"), ("Timeline", inq.timeline or "-")]
    mailer.send(
        kind="inquiry_team_alert", to=team, subject=f"New {kind_label.lower()}: {inq.name} ({reference})",
        template="mailer/staff_alert",
        context={"label": "New inquiry", "heading": f"New {kind_label.lower()} from {inq.name}", "rows": rows, "body": inq.description,
                 "cta_url": f"{settings.SITE_URL}/admin/inquiries/{inq.pk}", "cta_label": "Open the inquiry",
                 "links": [(f"CRM lead {lead.lead_number}", f"{settings.SITE_URL}/admin/crm/leads/{lead.pk}")] if lead else []},
        reply_to=inq.email,  # replying to the alert answers the person who wrote in
        idempotency_key=f"inquiry-team:{inq.pk}", related=inq,
    )
    mailer.send(
        kind="inquiry_confirmation", to=inq.email, subject=f"We received your message - {site.site_name} ({reference})",
        template="mailer/inquiry_received",
        context={"name": inq.name, "reference": reference, "inquiry_type": kind_label.lower(), "services": services,
                 "preheader": f"Thank you for contacting {site.site_name}. Your reference is {reference}."},
        idempotency_key=f"inquiry-confirmation:{inq.pk}", related=inq,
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
