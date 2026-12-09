from __future__ import annotations

import json
import logging

from django.conf import settings
from django.http import HttpResponse, HttpResponseNotFound, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from rest_framework import mixins, serializers, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.core.access import ResourcePermission

from . import events, sns
from .models import PROBLEM_STATUSES, EmailStatus, EmailSuppression, OutboundEmail
from .service import normalize

logger = logging.getLogger(__name__)
MAX_SNS_BODY = 512 * 1024


@csrf_exempt
@require_POST
def ses_events_webhook(request):
    """POST /api/v1/webhooks/ses/ - Amazon SNS HTTPS subscription for SES events.

    Disabled (404) until SES_SNS_TOPIC_ARN is set. Authentication is the SNS
    signature plus the topic ARN; there is no session, cookie or CSRF surface.
    """
    topic = settings.SES_SNS_TOPIC_ARN
    if not topic:
        return HttpResponseNotFound()
    if int(request.META.get("CONTENT_LENGTH") or 0) > MAX_SNS_BODY:
        return HttpResponse(status=413)
    try:
        message = json.loads(request.body.decode("utf-8"))
        if not isinstance(message, dict):
            raise ValueError
    except (ValueError, UnicodeDecodeError):
        return HttpResponse(status=400)
    try:
        sns.verify(message, topic)
    except sns.SnsError as exc:
        logger.warning("Rejected SNS message: %s", exc)
        return HttpResponse(status=403)

    kind = message.get("Type")
    if kind == "SubscriptionConfirmation":
        try:
            sns.confirm_subscription(message)
        except Exception:
            logger.exception("Could not confirm the SNS subscription")
            return HttpResponse(status=502)
        logger.info("SNS subscription confirmed for the SES events topic")
        return JsonResponse({"ok": True, "result": "subscribed"})
    if kind != "Notification":
        return JsonResponse({"ok": True, "result": "ignored"})
    try:
        payload = json.loads(message.get("Message") or "")
    except ValueError:
        return JsonResponse({"ok": True, "result": "ignored"})  # e.g. the SES "successfully validated" text
    if not isinstance(payload, dict):
        return JsonResponse({"ok": True, "result": "ignored"})
    result = events.handle_ses_event(payload, str(message.get("MessageId", "")))
    return JsonResponse({"ok": True, "result": result})


# --- Staff API ---------------------------------------------------------------


class OutboundEmailSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    is_problem = serializers.SerializerMethodField()
    is_suppressed = serializers.SerializerMethodField()

    class Meta:
        model = OutboundEmail
        fields = ["id", "kind", "to_email", "from_email", "reply_to", "subject", "status", "status_label", "is_problem", "is_suppressed",
                  "provider", "provider_message_id", "correlation_id", "related_type", "related_id", "has_attachment", "attempts", "error",
                  "created_at", "accepted_at", "delivered_at", "last_event_at"]

    def get_is_problem(self, obj) -> bool:
        return obj.status in PROBLEM_STATUSES

    def get_is_suppressed(self, obj) -> bool:
        return obj.to_email in self.context.get("suppressed", set())


class EmailLogViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Read-only delivery log. Contains recipient addresses and subjects, never bodies."""

    permission_classes = [ResourcePermission]
    permission_resource = "email_log"
    queryset = OutboundEmail.objects.all()
    serializer_class = OutboundEmailSerializer
    filterset_fields = ["status", "kind", "related_type", "related_id"]
    search_fields = ["to_email", "subject", "provider_message_id", "correlation_id"]
    ordering_fields = ["created_at", "status", "kind"]

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["suppressed"] = set(EmailSuppression.objects.values_list("email", flat=True))
        return ctx


class SuppressionSerializer(serializers.ModelSerializer):
    reason_label = serializers.CharField(source="get_reason_display", read_only=True)

    class Meta:
        model = EmailSuppression
        fields = ["id", "email", "reason", "reason_label", "note", "created_at"]
        read_only_fields = ["reason", "created_at"]

    def validate_email(self, value):
        value = normalize(value)
        if EmailSuppression.objects.filter(email=value).exists():
            raise serializers.ValidationError("This address is already suppressed.")
        return value


class SuppressionViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Addresses that are never emailed. Removing one allows sending again - only do
    that when the person confirmed the address works and wants our email."""

    permission_classes = [ResourcePermission]
    permission_resource = "email_log"
    permission_actions = {"create": "manage_settings", "destroy": "manage_settings"}
    queryset = EmailSuppression.objects.all()
    serializer_class = SuppressionSerializer
    search_fields = ["email"]
    filterset_fields = ["reason"]

    def perform_create(self, serializer):
        obj = serializer.save(reason=EmailSuppression.Reason.MANUAL, created_by=self.request.user)
        record(self.request, AuditLog.Action.CREATE, "email-suppression", obj, {"email": obj.email, "reason": obj.reason})

    def perform_destroy(self, instance):
        record(self.request, AuditLog.Action.DELETE, "email-suppression", instance, {"email": instance.email, "reason": instance.reason})
        instance.delete()


class EmailStatusView(APIView):
    """Configuration and health summary for administrators (no secrets)."""

    permission_classes = [ResourcePermission]
    permission_resource = "email_log"

    def get(self, request):
        from datetime import timedelta

        from django.db.models import Count
        from django.utils import timezone

        since = timezone.now() - timedelta(days=30)
        counts = {r["status"]: r["n"] for r in OutboundEmail.objects.filter(created_at__gte=since).values("status").annotate(n=Count("id"))}
        return Response({
            "enabled": settings.EMAIL_ENABLED,
            "provider": settings.EMAIL_PROVIDER,
            "from_email": settings.DEFAULT_FROM_EMAIL,
            "reply_to": settings.EMAIL_REPLY_TO,
            "delivery_events": bool(settings.SES_SNS_TOPIC_ARN) if settings.EMAIL_PROVIDER == "ses" else False,
            "last_30_days": [{"status": s.value, "label": s.label, "count": counts.get(s.value, 0)} for s in EmailStatus],
            "suppressed": EmailSuppression.objects.count(),
            "daily_limit": settings.EMAIL_DAILY_LIMIT,
            "sent_last_24_hours": OutboundEmail.objects.filter(accepted_at__gte=timezone.now() - timedelta(hours=24)).count(),
        })
