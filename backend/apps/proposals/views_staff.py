"""Proposal management API for staff (/api/v1/admin/proposals/...).

Access: proposals.* (approve = internal sign-off, send = client links), proposal_templates.*,
proposal_settings.manage_settings (apps.core.access)."""

from __future__ import annotations

from datetime import timedelta

import django_filters
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.core.access import has_perm
from apps.client_portal.services import file_response
from apps.crm.models import Lead
from apps.crm.permissions import IsCrmStaff
from apps.crm.views import _day_start

from . import services
from .outline import EXTRA_SECTIONS
from .models import (
    Billing,
    DiscountType,
    LineItemCategory,
    Proposal,
    ProposalAccessLink,
    ProposalComment,
    ProposalSettings,
    ProposalStatus,
    ProposalTemplate,
    TaxRate,
)
from .serializers import (
    CommentSerializer,
    LinkSerializer,
    ProposalCreateSerializer,
    ProposalListSerializer,
    ProposalPatchSerializer,
    ReviseSerializer,
    SaveTemplateSerializer,
    SendSerializer,
    SettingsSerializer,
    StatusChangeSerializer,
    TaxRateSerializer,
    TemplateSerializer,
    ProposalTransitionSerializer,
    VersionDetailSerializer,
    VersionSummarySerializer,
    client_document,
)
from .throttles import ProposalSendThrottle


class ProposalFilter(django_filters.FilterSet):
    status = django_filters.MultipleChoiceFilter(choices=ProposalStatus.choices)
    lead = django_filters.NumberFilter(field_name="lead_id")
    created_from = django_filters.DateFilter(method="filter_from")
    created_to = django_filters.DateFilter(method="filter_to")

    class Meta:
        model = Proposal
        fields = ["status", "lead"]

    def filter_from(self, qs, name, value):
        return qs.filter(created_at__gte=_day_start(value))

    def filter_to(self, qs, name, value):
        return qs.filter(created_at__lt=_day_start(value + timedelta(days=1)))


def _detail_payload(proposal: Proposal, request) -> dict:
    proposal = Proposal.objects.select_related("lead", "lead__assigned_to", "lead__organization", "current_version", "created_by").get(pk=proposal.pk)
    v = proposal.current_version
    versions = proposal.versions.select_related("created_by", "response").order_by("-version_number")
    user = request.user
    allowed = services.MANUAL_TRANSITIONS.get(proposal.status, set()) if has_perm(user, "proposals.edit") else set()
    if not has_perm(user, "proposals.approve"):
        allowed = allowed - {ProposalStatus.APPROVED}
    transitions = [{"value": s, "label": ProposalStatus(s).label} for s in sorted(allowed)]
    lead = proposal.lead
    return {
        **ProposalListSerializer(proposal).data,
        "internal_notes": proposal.internal_notes,
        "created_by": {"id": proposal.created_by.pk, "name": proposal.created_by.get_full_name() or proposal.created_by.email} if proposal.created_by else None,
        "lead": {**ProposalListSerializer(proposal).data["lead"],
                 "organization": {"id": lead.organization.pk, "name": lead.organization.organization_name,
                                  "status": lead.organization.organization_status} if lead.organization else None},
        "current_version": VersionDetailSerializer(v).data if v else None,
        "versions": VersionSummarySerializer(versions, many=True).data,
        # What this user may do now (workflow state AND their permissions); the server
        # enforces the same rules on each action.
        "actions": {
            "can_edit": services.is_editable(proposal) and has_perm(user, "proposals.edit"),
            "transitions": transitions,
            "can_send": proposal.status == ProposalStatus.APPROVED and has_perm(user, "proposals.send"),
            "can_resend": has_perm(user, "proposals.send"),
            "can_revise": proposal.status in services.REVISABLE and has_perm(user, "proposals.edit"),
            "can_delete": proposal.status == ProposalStatus.DRAFT and not proposal.versions.filter(locked_at__isnull=False).exists()
            and has_perm(user, "proposals.delete"),
            "can_save_template": has_perm(user, "proposal_templates.create"),
        },
        "readiness": services.readiness(v) if v and not v.is_locked else [],
        "links": LinkSerializer(ProposalAccessLink.objects.filter(version__proposal=proposal).select_related("version"), many=True).data,
        "comments": CommentSerializer(ProposalComment.objects.filter(version__proposal=proposal).select_related("version"), many=True).data,
        "status_history": StatusChangeSerializer(proposal.status_changes.select_related("changed_by", "version").order_by("-created_at", "-id"), many=True).data,
    }


class ProposalViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsCrmStaff]
    permission_resource = "proposals"
    # Defaults: reads -> view, create -> create, PATCH/draft/revise/transition/revoke -> edit,
    # delete -> delete. Moving to APPROVED additionally needs proposals.approve (see transition).
    permission_actions = {"send": "send", "rotate_link": "send", "save_as_template": "proposal_templates.create"}
    serializer_class = ProposalListSerializer
    filterset_class = ProposalFilter
    search_fields = ["proposal_number", "title", "lead__lead_number", "lead__contact_name", "lead__company_name",
                     "current_version__client_name", "current_version__client_company", "current_version__client_email"]
    ordering_fields = ["created_at", "updated_at", "proposal_number", "current_version__total", "current_version__valid_until", "status"]
    ordering = ["-created_at", "-id"]

    def get_queryset(self):
        return Proposal.objects.select_related("lead", "current_version")

    def get_throttles(self):
        if self.action in {"send", "rotate_link"}:
            return [ProposalSendThrottle()]
        return super().get_throttles()

    def list(self, request, *args, **kwargs):
        services.expire_due()
        return super().list(request, *args, **kwargs)

    def retrieve(self, request, *args, **kwargs):
        proposal = self.get_object()
        services.expire_if_due(proposal)
        return Response(_detail_payload(proposal, request))

    def _ok(self, proposal, extra: dict | None = None, code=status.HTTP_200_OK):
        return Response({**_detail_payload(proposal, self.request), **(extra or {})}, status=code)

    @extend_schema(request=ProposalCreateSerializer, responses=inline_serializer("ProposalDetail", {"id": serializers.IntegerField()}))
    def create(self, request):
        s = ProposalCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        lead = get_object_or_404(Lead, pk=s.validated_data["lead"])
        tpl_id = s.validated_data.get("template")
        template = get_object_or_404(ProposalTemplate, pk=tpl_id) if tpl_id else None
        proposal = services.create_proposal(lead, actor=request.user, request=request, template=template, title=s.validated_data.get("title", ""))
        return self._ok(proposal, code=status.HTTP_201_CREATED)

    @extend_schema(request=ProposalPatchSerializer)
    def partial_update(self, request, pk=None):
        proposal = self.get_object()
        s = ProposalPatchSerializer(data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        if "internal_notes" in s.validated_data and s.validated_data["internal_notes"] != proposal.internal_notes:
            proposal.internal_notes = s.validated_data["internal_notes"]
            proposal.save(update_fields=["internal_notes", "updated_at"])
            record(request, AuditLog.Action.UPDATE, services.RESOURCE, proposal, {"event": "internal_notes_updated"})
        return self._ok(proposal)

    def perform_destroy(self, instance):
        services.delete_draft(instance, request=self.request)

    @extend_schema(request=inline_serializer("DraftInput", {"title": serializers.CharField()}))
    @action(detail=True, methods=["put"])
    def draft(self, request, pk=None):
        proposal = services.save_draft(self.get_object(), request.data, actor=request.user, request=request)
        return self._ok(proposal)

    @extend_schema(request=ProposalTransitionSerializer)
    @action(detail=True, methods=["post"])
    def transition(self, request, pk=None):
        s = ProposalTransitionSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if s.validated_data["to_status"] == ProposalStatus.APPROVED and not has_perm(request.user, "proposals.approve"):
            raise PermissionDenied("Approving a proposal for sending needs the proposals approve permission.")
        proposal = services.transition(self.get_object(), s.validated_data["to_status"], actor=request.user, request=request,
                                       reason=s.validated_data.get("reason", ""))
        return self._ok(proposal)

    @extend_schema(request=SendSerializer)
    @action(detail=True, methods=["post"])
    def send(self, request, pk=None):
        s = SendSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        proposal = self.get_object()
        delivery = services.send(proposal, actor=request.user, request=request, recipient_email=s.validated_data.get("recipient_email", ""),
                                 message=s.validated_data.get("message", ""))
        return self._ok(proposal, {"delivery": delivery})

    @extend_schema(request=ReviseSerializer)
    @action(detail=True, methods=["post"])
    def revise(self, request, pk=None):
        s = ReviseSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return self._ok(services.revise(self.get_object(), actor=request.user, reason=s.validated_data["reason"], request=request))

    @extend_schema(responses=inline_serializer("ClientDocument", {"title": serializers.CharField()}))
    @action(detail=True, methods=["get"])
    def preview(self, request, pk=None):
        """Exactly what the client sees for a version (default: current)."""
        version = self._version(self.get_object(), request.query_params.get("version"))
        return Response(client_document(version))

    @extend_schema(responses={(200, "application/pdf"): bytes})
    @action(detail=True, methods=["get"])
    def pdf(self, request, pk=None):
        from .pdf import render_version

        proposal = self.get_object()
        version = self._version(proposal, request.query_params.get("version"))
        filename = f"{proposal.proposal_number}-v{version.version_number}.pdf"
        if version.pdf_file:  # sent versions: the stored, unchanged file
            return file_response(version.pdf_file, filename, "application/pdf")
        response = HttpResponse(render_version(version, draft=True), content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{filename.replace(".pdf", "-draft.pdf")}"'
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response

    def _version(self, proposal, number):
        if number in (None, ""):
            if proposal.current_version is None:
                raise ValidationError({"version": "This proposal has no version."})
            return proposal.current_version
        if not str(number).isdigit():
            raise ValidationError({"version": "Use a version number."})
        return get_object_or_404(proposal.versions, version_number=int(number))

    @extend_schema(request=None)
    @action(detail=True, methods=["post"], url_path=r"links/(?P<link_id>\d+)/revoke")
    def revoke_link(self, request, pk=None, link_id=None):
        link = get_object_or_404(ProposalAccessLink, pk=link_id, version__proposal=self.get_object())
        services.revoke_link(link, actor=request.user, request=request, reason=str(request.data.get("reason", ""))[:200])
        return self._ok(link.version.proposal)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"], url_path=r"links/(?P<link_id>\d+)/rotate")
    def rotate_link(self, request, pk=None, link_id=None):
        proposal = self.get_object()
        link = get_object_or_404(ProposalAccessLink, pk=link_id, version__proposal=proposal)
        delivery = services.rotate_link(link, actor=request.user, request=request, message=str(request.data.get("message", ""))[:2000])
        return self._ok(proposal, {"delivery": delivery})

    @extend_schema(request=SaveTemplateSerializer, responses=TemplateSerializer)
    @action(detail=True, methods=["post"], url_path="save-as-template")
    def save_as_template(self, request, pk=None):
        if not has_perm(request.user, "proposals.view"):
            raise PermissionDenied("You need access to proposals for this.")
        s = SaveTemplateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        tpl = services.save_as_template(self.get_object(), name=s.validated_data["name"], description=s.validated_data.get("description", ""),
                                        actor=request.user, request=request)
        return Response(TemplateSerializer(tpl).data, status=status.HTTP_201_CREATED)


class TemplateViewSet(viewsets.ModelViewSet):
    permission_classes = [IsCrmStaff]
    permission_resource = "proposal_templates"
    permission_actions = {"duplicate": "create"}
    serializer_class = TemplateSerializer
    queryset = ProposalTemplate.objects.select_related("created_by", "updated_by")
    filterset_fields = ["is_active", "service_type"]
    search_fields = ["name", "description"]
    ordering_fields = ["name", "updated_at", "created_at"]

    def perform_create(self, serializer):
        obj = serializer.save(created_by=self.request.user, updated_by=self.request.user)
        record(self.request, AuditLog.Action.CREATE, "proposal-template", obj, {"name": obj.name})

    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        record(self.request, AuditLog.Action.UPDATE, "proposal-template", obj, {k: "updated" if k == "content" else str(v)[:120]
                                                                                  for k, v in serializer.validated_data.items()})

    def perform_destroy(self, instance):
        # Safe: proposals copy template content, they never reference a template.
        record(self.request, AuditLog.Action.DELETE, "proposal-template", instance)
        instance.delete()

    @extend_schema(request=None, responses=TemplateSerializer)
    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        return Response(TemplateSerializer(services.duplicate_template(self.get_object(), actor=request.user, request=request)).data,
                        status=status.HTTP_201_CREATED)


class TaxRateViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Taxes are deactivated, never deleted (versions keep their own snapshot anyway)."""

    permission_classes = [IsCrmStaff]
    permission_resource = "proposal_settings"
    permission_actions = {"list": "proposals.view", "retrieve": "proposals.view", "create": "manage_settings",
                          "update": "manage_settings", "partial_update": "manage_settings"}
    serializer_class = TaxRateSerializer
    queryset = TaxRate.objects.all()
    filterset_fields = ["is_active"]
    pagination_class = None

    def perform_create(self, serializer):
        obj = serializer.save(created_by=self.request.user)
        record(self.request, AuditLog.Action.CREATE, "proposal-tax", obj, {"name": obj.name, "rate": str(obj.rate)})

    def perform_update(self, serializer):
        obj = serializer.save()
        record(self.request, AuditLog.Action.UPDATE, "proposal-tax", obj, {k: str(v) for k, v in serializer.validated_data.items()})


class SettingsView(APIView):
    permission_classes = [IsCrmStaff]
    permission_resource = "proposal_settings"
    permission_actions = {"GET": "proposals.view", "PATCH": "manage_settings"}

    @extend_schema(responses=SettingsSerializer)
    def get(self, request):
        return Response(SettingsSerializer(ProposalSettings.load()).data)

    @extend_schema(request=SettingsSerializer, responses=SettingsSerializer)
    def patch(self, request):
        obj = ProposalSettings.load()
        s = SettingsSerializer(obj, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save(updated_by=request.user)
        record(request, AuditLog.Action.UPDATE, "proposal-settings", obj, {k: "updated" if "terms" in k else str(v) for k, v in s.validated_data.items()})
        return Response(SettingsSerializer(obj).data)


class OverviewView(APIView):
    permission_classes = [IsCrmStaff]
    permission_resource = "proposals"

    @extend_schema(responses=inline_serializer("ProposalOverview", {"total": serializers.IntegerField()}))
    def get(self, request):
        services.expire_due()
        counts = {r["status"]: r["n"] for r in Proposal.objects.values("status").annotate(n=Count("id"))}
        ever_sent = [ProposalStatus.SENT, ProposalStatus.VIEWED, ProposalStatus.ACCEPTED, ProposalStatus.REJECTED, ProposalStatus.EXPIRED]
        value = {}
        rows = (Proposal.objects.filter(status__in=ever_sent).values("current_version__currency")
                .annotate(quoted=Sum("current_version__total"), accepted=Sum("current_version__total", filter=Q(status=ProposalStatus.ACCEPTED))))
        for r in rows:
            value[r["current_version__currency"]] = {"quoted": f"{r['quoted'] or 0:.2f}", "accepted": f"{r['accepted'] or 0:.2f}"}
        recent = Proposal.objects.select_related("lead", "current_version").order_by("-updated_at")[:8]
        return Response({
            "total": sum(counts.values()),
            "by_status": [{"status": s.value, "label": s.label, "count": counts.get(s.value, 0)} for s in ProposalStatus],
            "value_by_currency": value,
            "recent": ProposalListSerializer(recent, many=True).data,
        })


class OptionsView(APIView):
    permission_classes = [IsCrmStaff]
    permission_resource = "proposals"

    @extend_schema(responses=inline_serializer("ProposalOptions", {"statuses": serializers.ListField()}))
    def get(self, request):
        def choices(c):
            return [{"value": v, "label": label} for v, label in c.choices]

        return Response({
            "statuses": choices(ProposalStatus),
            "discount_types": choices(DiscountType),
            "line_item_categories": choices(LineItemCategory),
            "billing_options": choices(Billing),
            "sections": [{"key": k, "title": title, "hint": hint} for k, (title, hint) in EXTRA_SECTIONS.items()],
            "taxes": TaxRateSerializer(TaxRate.objects.filter(is_active=True), many=True).data,
            "templates": [{"id": t.pk, "name": t.name, "service_type": t.service_type, "description": t.description}
                          for t in ProposalTemplate.objects.filter(is_active=True)],
            "settings": SettingsSerializer(ProposalSettings.load()).data,
        })
