"""CRM staff API (/api/v1/admin/crm/...). ADMIN and SUPER_ADMIN only.

Leads are never hard-deleted (archive instead). Status, assignment, archive
and organization changes are separate actions validated by services.py.
"""

from __future__ import annotations

from datetime import datetime, time, timedelta

import django_filters
from django.db.models import Case, Count, IntegerField, Value, When
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import FollowUp, Lead, LeadPriority, LeadSource, LeadStatus
from apps.core.access import has_perm

from .permissions import IsCrmStaff
from .serializers import (
    ActivityCreateSerializer,
    ActivitySerializer,
    AssignmentSerializer,
    AssignSerializer,
    FollowUpPatchSerializer,
    FollowUpSerializer,
    FollowUpWriteSerializer,
    LeadDetailSerializer,
    LeadListSerializer,
    LeadWriteSerializer,
    LinkOrganizationSerializer,
    OutcomeSerializer,
    ReasonSerializer,
    StatusChangeSerializer,
    TransitionSerializer,
    brief,
    options_payload,
)
from .stats import overview
from .timeutils import business_tz


def _day_start(d):
    return datetime.combine(d, time.min, tzinfo=business_tz())


def _assignee_filter(qs, value: str, field: str = "assigned_to"):
    if value == "none":
        return qs.filter(**{f"{field}__isnull": True})
    if value == "me":
        return qs  # resolved in the view (needs request.user)
    if value.isdigit():
        return qs.filter(**{f"{field}_id": int(value)})
    raise ValidationError({field: "Use a staff id, 'me' or 'none'."})


class LeadFilter(django_filters.FilterSet):
    status = django_filters.MultipleChoiceFilter(choices=LeadStatus.choices)
    source = django_filters.MultipleChoiceFilter(choices=LeadSource.choices)
    priority = django_filters.MultipleChoiceFilter(choices=LeadPriority.choices)
    assigned_to = django_filters.CharFilter(method="filter_assigned")
    created_from = django_filters.DateFilter(method="filter_created_from")
    created_to = django_filters.DateFilter(method="filter_created_to")
    follow_up = django_filters.ChoiceFilter(
        choices=[("overdue", "overdue"), ("today", "today"), ("upcoming", "upcoming"), ("none", "none")], method="filter_follow_up"
    )
    archived = django_filters.ChoiceFilter(choices=[("false", "false"), ("true", "true"), ("all", "all")], method="filter_archived")
    has_organization = django_filters.BooleanFilter(field_name="organization", lookup_expr="isnull", exclude=True)

    class Meta:
        model = Lead
        fields = ["status", "source", "priority"]

    def filter_assigned(self, qs, name, value):
        if value == "me":
            return qs.filter(assigned_to=self.request.user)
        return _assignee_filter(qs, value)

    def filter_created_from(self, qs, name, value):
        return qs.filter(created_at__gte=_day_start(value))

    def filter_created_to(self, qs, name, value):
        return qs.filter(created_at__lt=_day_start(value + timedelta(days=1)))

    def filter_follow_up(self, qs, name, value):
        if value == "none":
            return qs.filter(next_follow_up_at__isnull=True)
        ids = services.bucket_filter(FollowUp.objects.all(), value).values("lead_id")
        return qs.filter(pk__in=ids)

    def filter_archived(self, qs, name, value):
        if value == "true":
            return qs.filter(archived_at__isnull=False)
        if value == "all":
            return qs
        return qs.filter(archived_at__isnull=True)

    @property
    def qs(self):
        qs = super().qs
        if "archived" not in self.data:  # default: active leads only
            qs = qs.filter(archived_at__isnull=True)
        return qs


PRIORITY_RANK = Case(
    When(priority=LeadPriority.URGENT, then=Value(4)), When(priority=LeadPriority.HIGH, then=Value(3)),
    When(priority=LeadPriority.NORMAL, then=Value(2)), default=Value(1), output_field=IntegerField(),
)
STATUS_RANK = Case(*[When(status=s, then=Value(i)) for i, s in enumerate(LeadStatus.values)], output_field=IntegerField())


class LeadViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsCrmStaff]
    permission_resource = "leads"
    # Defaults: reads -> leads.view, create -> leads.create, every other write (status,
    # assignment, activities, archive, organization link) -> leads.edit.
    filterset_class = LeadFilter
    search_fields = ["lead_number", "contact_name", "email", "phone", "company_name"]
    ordering_fields = ["created_at", "updated_at", "next_follow_up_at", "last_activity_at", "contact_name", "company_name", "priority_rank", "status_rank", "lead_number"]
    ordering = ["-created_at", "-id"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        return (
            Lead.objects.select_related("assigned_to", "inquiry", "organization", "created_by", "archived_by")
            .annotate(priority_rank=PRIORITY_RANK, status_rank=STATUS_RANK, proposal_count=Count("proposals", distinct=True))
        )

    def get_object(self):
        # Detail routes ignore list filters (e.g. the default "hide archived"), so
        # archived leads can still be opened and restored.
        lead = get_object_or_404(self.get_queryset(), pk=self.kwargs["pk"])
        self.check_object_permissions(self.request, lead)
        return lead

    def get_serializer_class(self):
        if self.action == "list":
            return LeadListSerializer
        if self.action in {"create", "partial_update", "update"}:
            return LeadWriteSerializer
        return LeadDetailSerializer

    def _detail(self, lead, code=status.HTTP_200_OK):
        lead = self.get_queryset().get(pk=lead.pk)
        return Response(LeadDetailSerializer(lead, context=self.get_serializer_context()).data, status=code)

    @extend_schema(responses=LeadDetailSerializer)
    def create(self, request, *args, **kwargs):
        s = LeadWriteSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        lead = services.create_manual_lead(dict(s.validated_data), actor=request.user, request=request)
        return self._detail(lead, status.HTTP_201_CREATED)

    @extend_schema(responses=LeadDetailSerializer)
    def partial_update(self, request, *args, **kwargs):
        lead = self.get_object()
        s = LeadWriteSerializer(lead, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        services.update_lead(lead, dict(s.validated_data), actor=request.user, request=request)
        return self._detail(lead)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @extend_schema(request=TransitionSerializer, responses=LeadDetailSerializer)
    @action(detail=True, methods=["post"])
    def transition(self, request, pk=None):
        s = TransitionSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        lead = services.change_status(self.get_object(), s.validated_data["to_status"], actor=request.user, request=request,
                                      reason=s.validated_data.get("reason", ""))
        return self._detail(lead)

    @extend_schema(request=AssignSerializer, responses=LeadDetailSerializer)
    @action(detail=True, methods=["post"])
    def assign(self, request, pk=None):
        s = AssignSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if "assigned_to" not in s.validated_data:
            raise ValidationError({"assigned_to": "Choose a person, or null to unassign."})
        lead = services.assign_lead(self.get_object(), s.validated_data["assigned_to"], actor=request.user, request=request,
                                    note=s.validated_data.get("note", ""))
        return self._detail(lead)

    @extend_schema(request=ReasonSerializer, responses=LeadDetailSerializer)
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        s = ReasonSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return self._detail(services.archive_lead(self.get_object(), actor=request.user, request=request, reason=s.validated_data.get("reason", "")))

    @extend_schema(request=None, responses=LeadDetailSerializer)
    @action(detail=True, methods=["post"])
    def unarchive(self, request, pk=None):
        return self._detail(services.unarchive_lead(self.get_object(), actor=request.user, request=request))

    @extend_schema(request=ActivityCreateSerializer, responses=ActivitySerializer(many=True))
    @action(detail=True, methods=["get", "post"])
    def activities(self, request, pk=None):
        lead = self.get_object()
        if request.method == "POST":
            s = ActivityCreateSerializer(data=request.data)
            s.is_valid(raise_exception=True)
            act = services.log_activity(lead, actor=request.user, request=request, kind=s.validated_data["kind"],
                                        summary=s.validated_data["summary"], body=s.validated_data.get("body", ""),
                                        occurred_at=s.validated_data.get("occurred_at"))
            return Response(ActivitySerializer(act).data, status=status.HTTP_201_CREATED)
        qs = lead.activities.select_related("created_by")
        kind = request.query_params.get("kind")
        if kind:
            qs = qs.filter(kind=kind)
        page = self.paginate_queryset(qs)
        return self.get_paginated_response(ActivitySerializer(page, many=True).data)

    @extend_schema(responses=StatusChangeSerializer(many=True))
    @action(detail=True, methods=["get"], url_path="status-history")
    def status_history(self, request, pk=None):
        rows = self.get_object().status_changes.select_related("changed_by").order_by("-created_at", "-id")
        return Response(StatusChangeSerializer(rows, many=True).data)

    @extend_schema(responses=AssignmentSerializer(many=True))
    @action(detail=True, methods=["get"])
    def assignments(self, request, pk=None):
        rows = self.get_object().assignments.select_related("from_user", "to_user", "assigned_by").order_by("-created_at", "-id")
        return Response(AssignmentSerializer(rows, many=True).data)

    @extend_schema(responses=FollowUpSerializer(many=True))
    @action(detail=True, methods=["get"], url_path="follow-ups")
    def follow_ups(self, request, pk=None):
        rows = self.get_object().follow_ups.select_related("lead", "assigned_to", "completed_by", "created_by")
        return Response(FollowUpSerializer(rows, many=True).data)

    @extend_schema(responses=inline_serializer("OrgMatch", {"id": serializers.IntegerField(), "name": serializers.CharField()}, many=True))
    @action(detail=True, methods=["get"], url_path="organization-matches")
    def organization_matches(self, request, pk=None):
        _require_org_access(request)
        rows = services.organization_matches(self.get_object())
        return Response([{
            "id": o.pk, "name": o.organization_name, "primary_contact_name": o.primary_contact_name,
            "primary_contact_email": o.primary_contact_email, "status": o.organization_status,
            "status_label": o.get_organization_status_display(),
        } for o in rows])

    @extend_schema(request=LinkOrganizationSerializer, responses=LeadDetailSerializer)
    @action(detail=True, methods=["post"], url_path="link-organization")
    def link_organization(self, request, pk=None):
        from apps.client_portal.models import ClientOrganization

        _require_org_access(request)
        s = LinkOrganizationSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        org_id = s.validated_data["organization"]
        org = get_object_or_404(ClientOrganization, pk=org_id) if org_id is not None else None
        return self._detail(services.link_organization(self.get_object(), org, actor=request.user, request=request))


def _require_org_access(request):
    """Client organizations are Client Management data: the lead permission alone is not enough."""
    if not has_perm(request.user, "client_organizations.view"):
        raise PermissionDenied("You need access to client organizations for this.")


class FollowUpFilter(django_filters.FilterSet):
    status = django_filters.MultipleChoiceFilter(choices=FollowUp.Status.choices)
    bucket = django_filters.ChoiceFilter(
        choices=[(b, b) for b in ("overdue", "today", "upcoming", "pending")], method="filter_bucket"
    )
    assigned_to = django_filters.CharFilter(method="filter_assigned")
    lead = django_filters.NumberFilter(field_name="lead_id")
    due_from = django_filters.DateFilter(method="filter_due_from")
    due_to = django_filters.DateFilter(method="filter_due_to")

    class Meta:
        model = FollowUp
        fields = ["status", "lead"]

    def filter_bucket(self, qs, name, value):
        return services.bucket_filter(qs, value)

    def filter_assigned(self, qs, name, value):
        if value == "me":
            return qs.filter(assigned_to=self.request.user)
        return _assignee_filter(qs, value)

    def filter_due_from(self, qs, name, value):
        return qs.filter(due_at__gte=_day_start(value))

    def filter_due_to(self, qs, name, value):
        return qs.filter(due_at__lt=_day_start(value + timedelta(days=1)))


class FollowUpViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsCrmStaff]
    permission_resource = "leads"
    permission_actions = {"create": "edit"}  # follow-ups are part of working a lead
    serializer_class = FollowUpSerializer
    filterset_class = FollowUpFilter
    search_fields = ["description", "lead__contact_name", "lead__company_name", "lead__lead_number"]
    ordering_fields = ["due_at", "created_at"]
    ordering = ["due_at", "id"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        return FollowUp.objects.filter(lead__archived_at__isnull=True).select_related("lead", "assigned_to", "completed_by", "created_by")

    @extend_schema(request=FollowUpWriteSerializer, responses=FollowUpSerializer)
    def create(self, request, *args, **kwargs):
        s = FollowUpWriteSerializer(data=request.data, context={"creating": True})
        s.is_valid(raise_exception=True)
        d = s.validated_data
        fu = services.create_follow_up(d["lead"], due_at=d["due_at"], description=d["description"], assigned_to=d.get("assigned_to"),
                                       actor=request.user, request=request)
        return Response(FollowUpSerializer(fu).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=FollowUpPatchSerializer, responses=FollowUpSerializer)
    def partial_update(self, request, *args, **kwargs):
        fu = self.get_object()
        s = FollowUpPatchSerializer(data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        data = dict(s.validated_data)
        services.update_follow_up(fu, data, actor=request.user, request=request)
        return Response(FollowUpSerializer(fu).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @extend_schema(request=OutcomeSerializer, responses=FollowUpSerializer)
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        s = OutcomeSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        fu = services.complete_follow_up(self.get_object(), actor=request.user, outcome=s.validated_data.get("outcome", ""), request=request)
        return Response(FollowUpSerializer(fu).data)

    @extend_schema(request=ReasonSerializer, responses=FollowUpSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        s = ReasonSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        fu = services.cancel_follow_up(self.get_object(), actor=request.user, reason=s.validated_data.get("reason", ""), request=request)
        return Response(FollowUpSerializer(fu).data)


class OverviewView(APIView):
    permission_classes = [IsCrmStaff]
    permission_resource = "leads"

    @extend_schema(
        parameters=[OpenApiParameter("from", str), OpenApiParameter("to", str), OpenApiParameter("assigned_to", str)],
        responses=inline_serializer("CrmOverview", {"total": serializers.IntegerField()}),
    )
    def get(self, request):
        f = serializers.DateField(required=False)
        try:
            date_from = f.to_internal_value(request.query_params["from"]) if request.query_params.get("from") else None
            date_to = f.to_internal_value(request.query_params["to"]) if request.query_params.get("to") else None
        except serializers.ValidationError as exc:
            raise ValidationError({"from": "Use dates like 2026-01-31."}) from exc
        if date_from and date_to and date_from > date_to:
            raise ValidationError({"from": "The start date is after the end date."})
        if date_from and date_to and (date_to - date_from).days > 3 * 366:
            raise ValidationError({"from": "Choose a range of three years or less."})
        who = request.query_params.get("assigned_to", "")
        assignee, unassigned = None, False
        if who == "me":
            assignee = request.user
        elif who == "none":
            unassigned = True
        elif who.isdigit():
            assignee = get_object_or_404(services.crm_staff_queryset(), pk=int(who))
        data = overview(date_from=date_from, date_to=date_to, assigned_to=assignee, unassigned=unassigned)
        data["due_follow_ups"] = FollowUpSerializer(data["due_follow_ups"], many=True).data
        data["recent_activity"] = [
            {**ActivitySerializer(a).data, "lead": {"id": a.lead_id, "lead_number": a.lead.lead_number, "contact_name": a.lead.contact_name}}
            for a in data["recent_activity"]
        ]
        return Response(data)


class OptionsView(APIView):
    permission_classes = [IsCrmStaff]
    permission_resource = "leads"

    @extend_schema(responses=inline_serializer("CrmOptions", {"statuses": serializers.ListField()}))
    def get(self, request):
        payload = options_payload()
        payload["me"] = brief(request.user)
        return Response(payload)


