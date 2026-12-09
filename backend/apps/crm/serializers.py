"""CRM staff API serializers. Read and write shapes are separate; status,
assignment, archive and organization changes go through dedicated actions
(see views.py) so the generic update can never bypass the workflow."""

from __future__ import annotations

from datetime import timedelta

from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.models import User

from .models import FollowUp, Lead, LeadActivity, LeadAssignment, LeadSource, LeadStatus, LeadStatusChange
from .services import allowed_transitions, crm_staff_queryset, follow_up_bucket, inquiry_reference


class StaffBriefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.SerializerMethodField()
    email = serializers.EmailField()

    def get_name(self, obj) -> str:
        return obj.get_full_name() or obj.email


def brief(user):
    return StaffBriefSerializer(user).data if user else None


StaffBrief = extend_schema_field(StaffBriefSerializer(allow_null=True))


class LeadListSerializer(serializers.ModelSerializer):
    source_label = serializers.CharField(source="get_source_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    priority_label = serializers.CharField(source="get_priority_display", read_only=True)
    assigned_to = serializers.SerializerMethodField()
    inquiry_reference = serializers.SerializerMethodField()
    proposal_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Lead
        fields = [
            "id", "lead_number", "contact_name", "email", "phone", "company_name", "subject", "source", "source_label",
            "status", "status_label", "priority", "priority_label", "assigned_to", "inquiry_reference",
            "next_follow_up_at", "last_activity_at", "last_contacted_at", "created_at", "updated_at", "archived_at",
            "proposal_count",
        ]

    @StaffBrief
    def get_assigned_to(self, obj):
        return brief(obj.assigned_to)

    def get_inquiry_reference(self, obj) -> str | None:
        return inquiry_reference(obj.inquiry) if obj.inquiry_id else None


class LeadDetailSerializer(LeadListSerializer):
    service_interest_label = serializers.CharField(source="get_service_interest_display", read_only=True)
    inquiry = serializers.SerializerMethodField()
    organization = serializers.SerializerMethodField()
    created_by = serializers.SerializerMethodField()
    archived_by = serializers.SerializerMethodField()
    allowed_transitions = serializers.SerializerMethodField()

    class Meta(LeadListSerializer.Meta):
        fields = LeadListSerializer.Meta.fields + [
            "website", "service_interest", "service_interest_label", "description", "budget_range", "timeline",
            "won_at", "lost_at", "outcome_reason", "inquiry", "organization", "created_by", "archived_by",
            "allowed_transitions",
        ]

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_inquiry(self, obj):
        inq = obj.inquiry
        if inq is None:
            return None
        return {
            "id": inq.pk, "reference": inquiry_reference(inq), "inquiry_type": inq.inquiry_type,
            "inquiry_type_label": inq.get_inquiry_type_display(), "status": inq.status, "status_label": inq.get_status_display(),
            "reference_url": inq.reference_url, "preferred_contact": inq.get_preferred_contact_display(), "received_at": inq.created_at,
        }

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_organization(self, obj):
        org = obj.organization
        if org is None:
            return None
        return {"id": org.pk, "name": org.organization_name, "status": org.organization_status, "status_label": org.get_organization_status_display()}

    @StaffBrief
    def get_created_by(self, obj):
        return brief(obj.created_by)

    @StaffBrief
    def get_archived_by(self, obj):
        return brief(obj.archived_by)

    def get_allowed_transitions(self, obj) -> list[dict]:
        if obj.archived_at:
            return []
        return [{"value": s, "label": LeadStatus(s).label, "requires_reason": obj.status in {LeadStatus.WON, LeadStatus.LOST}}
                for s in allowed_transitions(obj)]


def _staff_field(**kw):
    return serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), allow_null=True, required=False, **kw)


class LeadWriteSerializer(serializers.ModelSerializer):
    """Editable details. Status, assignment, archive and organization have their own actions."""

    assigned_to = _staff_field(write_only=True)
    initial_note = serializers.CharField(required=False, allow_blank=True, write_only=True, max_length=5000)

    class Meta:
        model = Lead
        fields = [
            "contact_name", "email", "phone", "company_name", "website", "subject", "service_interest", "description",
            "budget_range", "timeline", "priority", "source", "assigned_to", "initial_note",
        ]
        extra_kwargs = {"contact_name": {"min_length": 2}}

    def validate_email(self, value):
        return value.strip().lower()

    def validate_phone(self, value):
        cleaned = value.strip()
        if cleaned and not all(c.isdigit() or c in "+-() ." for c in cleaned):
            raise serializers.ValidationError("Enter a valid phone number.")
        return cleaned

    def validate(self, attrs):
        if self.instance is None and not attrs.get("source"):
            raise serializers.ValidationError({"source": "Choose where this lead came from."})
        if self.instance is not None:
            attrs.pop("assigned_to", None)
            attrs.pop("initial_note", None)
        return attrs


class TransitionSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=LeadStatus.choices)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class AssignSerializer(serializers.Serializer):
    assigned_to = _staff_field()
    note = serializers.CharField(required=False, allow_blank=True, max_length=1000)


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class LinkOrganizationSerializer(serializers.Serializer):
    organization = serializers.IntegerField(allow_null=True)


class ActivitySerializer(serializers.ModelSerializer):
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    created_by = serializers.SerializerMethodField()

    class Meta:
        model = LeadActivity
        fields = ["id", "kind", "kind_label", "summary", "body", "occurred_at", "created_by", "created_at"]

    @StaffBrief
    def get_created_by(self, obj):
        return brief(obj.created_by)


class ActivityCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=[(k, v) for k, v in LeadActivity.Kind.choices if k != LeadActivity.Kind.SYSTEM])
    summary = serializers.CharField(max_length=200)
    body = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    occurred_at = serializers.DateTimeField(required=False)

    def validate_occurred_at(self, value):
        if value > timezone.now() + timedelta(minutes=5):
            raise serializers.ValidationError("Activities record what already happened. Schedule a follow-up for future work.")
        return value


class StatusChangeSerializer(serializers.ModelSerializer):
    from_label = serializers.SerializerMethodField()
    to_label = serializers.CharField(source="get_to_status_display", read_only=True)
    changed_by = serializers.SerializerMethodField()

    class Meta:
        model = LeadStatusChange
        fields = ["id", "from_status", "from_label", "to_status", "to_label", "reason", "changed_by", "created_at"]

    def get_from_label(self, obj) -> str:
        return obj.get_from_status_display() if obj.from_status else ""

    @StaffBrief
    def get_changed_by(self, obj):
        return brief(obj.changed_by)


class AssignmentSerializer(serializers.ModelSerializer):
    from_user = serializers.SerializerMethodField()
    to_user = serializers.SerializerMethodField()
    assigned_by = serializers.SerializerMethodField()

    class Meta:
        model = LeadAssignment
        fields = ["id", "from_user", "to_user", "assigned_by", "note", "created_at"]

    @StaffBrief
    def get_from_user(self, obj):
        return brief(obj.from_user)

    @StaffBrief
    def get_to_user(self, obj):
        return brief(obj.to_user)

    @StaffBrief
    def get_assigned_by(self, obj):
        return brief(obj.assigned_by)


class FollowUpSerializer(serializers.ModelSerializer):
    lead = serializers.SerializerMethodField()
    assigned_to = serializers.SerializerMethodField()
    completed_by = serializers.SerializerMethodField()
    created_by = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    bucket = serializers.SerializerMethodField()

    class Meta:
        model = FollowUp
        fields = [
            "id", "lead", "due_at", "description", "assigned_to", "status", "status_label", "bucket", "outcome",
            "completed_at", "completed_by", "cancelled_at", "reminder_sent_at", "created_by", "created_at", "updated_at",
        ]

    @extend_schema_field(serializers.DictField())
    def get_lead(self, obj):
        lead = obj.lead
        return {"id": lead.pk, "lead_number": lead.lead_number, "contact_name": lead.contact_name, "company_name": lead.company_name, "status": lead.status}

    @StaffBrief
    def get_assigned_to(self, obj):
        return brief(obj.assigned_to)

    @StaffBrief
    def get_completed_by(self, obj):
        return brief(obj.completed_by)

    @StaffBrief
    def get_created_by(self, obj):
        return brief(obj.created_by)

    def get_bucket(self, obj) -> str:
        return follow_up_bucket(obj)


class FollowUpWriteSerializer(serializers.Serializer):
    lead = serializers.PrimaryKeyRelatedField(queryset=Lead.objects.all(), required=False)
    due_at = serializers.DateTimeField()
    description = serializers.CharField(max_length=2000)
    assigned_to = _staff_field()

    def validate(self, attrs):
        if self.context.get("creating") and "lead" not in attrs:
            raise serializers.ValidationError({"lead": "Choose the lead."})
        if self.context.get("creating") and attrs["due_at"] < timezone.now() - timedelta(minutes=5):
            raise serializers.ValidationError({"due_at": "Choose a time in the future."})
        return attrs


class FollowUpPatchSerializer(FollowUpWriteSerializer):
    lead = None  # a follow-up never moves to another lead (field removed, input ignored)
    due_at = serializers.DateTimeField(required=False)
    description = serializers.CharField(max_length=2000, required=False)


class OutcomeSerializer(serializers.Serializer):
    outcome = serializers.CharField(required=False, allow_blank=True, max_length=2000)


def options_payload() -> dict:
    def choices(c):
        return [{"value": v, "label": label} for v, label in c.choices]

    from apps.inquiries.models import ProjectInquiry

    return {
        "statuses": choices(LeadStatus),
        "sources": choices(LeadSource),
        "manual_sources": [c for c in choices(LeadSource) if c["value"] != LeadSource.WEBSITE_CONTACT_FORM],
        "priorities": choices(Lead._meta.get_field("priority")),
        "service_interests": choices(ProjectInquiry.ProjectType),
        "activity_kinds": [c for c in choices(LeadActivity.Kind) if c["value"] != LeadActivity.Kind.SYSTEM],
        "staff": [brief(u) for u in crm_staff_queryset()],
    }
