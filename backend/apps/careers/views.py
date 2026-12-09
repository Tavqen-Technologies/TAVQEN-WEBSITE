from __future__ import annotations

import mimetypes

from django.conf import settings
from django.db import transaction
from django.db.models import Count
from django.http import FileResponse, Http404
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.cms.models import SiteSettings
from apps.core.access import ResourcePermission
from apps.core.throttles import SubmissionThrottle
from apps.core.utils import client_ip
from apps.mailer import service as mailer
from apps.core.viewsets import CmsModelViewSet, PublicReadOnlyViewSet

from .models import JobApplication, JobOpening
from .serializers import (
    JobApplicationAdminSerializer,
    JobApplicationCreateSerializer,
    JobOpeningAdminSerializer,
    JobOpeningDetailSerializer,
    JobOpeningListSerializer,
)


class PublicCareerViewSet(PublicReadOnlyViewSet):
    queryset = JobOpening.objects.order_by("display_order", "-published_at")
    filterset_fields = ["employment_type", "workplace", "department"]
    search_fields = ["title", "department", "location", "summary"]
    pagination_class = None

    def get_serializer_class(self):
        return JobOpeningDetailSerializer if self.action == "retrieve" else JobOpeningListSerializer


class ApplicationCreateView(mixins.CreateModelMixin, viewsets.GenericViewSet):
    """POST /api/v1/applications/ - multipart form with a résumé file."""

    serializer_class = JobApplicationCreateSerializer
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [SubmissionThrottle]
    authentication_classes = []  # public form; avoids session CSRF coupling

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.pop("website", ""):
            # Honeypot triggered: pretend success, store nothing.
            return Response({"ok": True}, status=status.HTTP_201_CREATED)
        serializer.validated_data.pop("consent", None)
        resume = serializer.validated_data.get("resume")
        with transaction.atomic():
            application = serializer.save(
                ip_address=client_ip(request),
                user_agent=request.META.get("HTTP_USER_AGENT", "")[:300],
                resume_original_name=(resume.name if resume else "")[:255],
            )
            transaction.on_commit(lambda: _notify_application(application))
        return Response({"ok": True, "reference": f"APP-{application.pk:05d}"}, status=status.HTTP_201_CREATED)


def _notify_application(app: JobApplication) -> None:
    site = SiteSettings.load()
    team = settings.NOTIFY_EMAILS or [e for e in [site.careers_email, site.contact_email] if e]
    reference = f"APP-{app.pk:05d}"
    # The résumé is never attached: it stays in private storage behind the CMS permission check.
    mailer.send(
        kind="application_team_alert", to=team, subject=f"New application: {app.position} - {app.name} ({reference})",
        template="mailer/staff_alert",
        context={"label": "Careers", "heading": f"New application for {app.position}",
                 "rows": [("Reference", reference), ("Position", app.position), ("Name", app.name), ("Email", app.email)],
                 "cta_url": f"{settings.SITE_URL}/admin/applications/{app.pk}", "cta_label": "Review the application"},
        reply_to=app.email, idempotency_key=f"application-team:{app.pk}", related=app,
    )
    mailer.send(
        kind="application_confirmation", to=app.email, subject=f"We received your application - {site.site_name} ({reference})",
        template="mailer/application_received",
        context={"name": app.name, "position": app.position, "reference": reference,
                 "preheader": f"Thank you for applying for {app.position}. Your reference is {reference}."},
        reply_to=site.careers_email or None, idempotency_key=f"application-confirmation:{app.pk}", related=app,
    )


class JobOpeningAdminViewSet(CmsModelViewSet):
    permission_resource = "careers"
    queryset = JobOpening.objects.annotate(application_count=Count("applications"))
    serializer_class = JobOpeningAdminSerializer
    filterset_fields = ["status", "employment_type", "workplace"]
    search_fields = ["title", "department", "location"]
    ordering_fields = ["display_order", "title", "created_at", "status", "closes_on"]
    resource_name = "careers"


class ApplicationAdminViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """Confidential: needs the applications.* permissions (administrators by default)."""

    queryset = JobApplication.objects.select_related("opening")
    serializer_class = JobApplicationAdminSerializer
    permission_classes = [ResourcePermission]
    permission_resource = "applications"
    filterset_fields = ["status", "opening"]
    search_fields = ["name", "email", "position"]
    ordering_fields = ["created_at", "status", "name"]

    def perform_update(self, serializer):
        obj = serializer.save()
        record(self.request, AuditLog.Action.UPDATE, "applications", obj, {k: str(v) for k, v in serializer.validated_data.items()})

    def perform_destroy(self, instance):
        record(self.request, AuditLog.Action.DELETE, "applications", instance)
        instance.delete()

    @extend_schema(responses={200: bytes})
    @action(detail=True, methods=["get"])
    def resume(self, request, pk=None):
        app = self.get_object()
        if not app.resume:
            raise Http404
        try:
            handle = app.resume.open("rb")
        except FileNotFoundError as exc:
            raise Http404 from exc
        filename = app.resume_original_name or app.resume.name.rsplit("/", 1)[-1]
        content_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"
        response = FileResponse(handle, as_attachment=True, filename=filename, content_type=content_type)
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response
