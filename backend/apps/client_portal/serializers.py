"""
Serializers. Client-facing serializers list their fields explicitly and never
include internal notes, staff-only messages, draft records or other tenants'
data. Staff serializers live at the bottom.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.models import User
from apps.core.access import STAFF_ROLES, has_perm, users_with_queryset

from .models import (
    ClientApproval,
    ClientDocument,
    ClientInvitation,
    ClientInvoice,
    ClientMembership,
    ClientNotification,
    ClientOrganization,
    ClientPayment,
    ClientProject,
    ClientProjectMember,
    ClientRole,
    ProjectMilestone,
    ProjectUpdate,
    SupportAttachment,
    SupportMessage,
    SupportTicket,
)
from .permissions import CAPABILITIES, capabilities


def person(user, staff_label: bool = False) -> str:
    if user is None:
        return "Tavqen team" if staff_label else "Former member"
    return user.get_full_name() or (user.first_name or user.email.split("@")[0])


# ===========================================================================
# Client-facing
# ===========================================================================


class ClientOrganizationSerializer(serializers.ModelSerializer):
    type_label = serializers.CharField(source="get_organization_type_display", read_only=True)

    class Meta:
        model = ClientOrganization
        fields = [
            "id", "organization_name", "organization_slug", "organization_type", "type_label", "primary_contact_name",
            "primary_contact_email", "contact_phone", "website", "billing_address", "country", "allow_owner_invitations",
        ]
        read_only_fields = fields


class ClientMemberSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    email = serializers.EmailField(source="user.email", read_only=True)
    role_label = serializers.CharField(source="get_role_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    is_me = serializers.SerializerMethodField()

    class Meta:
        model = ClientMembership
        fields = ["id", "name", "email", "role", "role_label", "status", "status_label", "job_title", "joined_at", "is_me"]

    def get_name(self, obj) -> str:
        return person(obj.user)

    def get_is_me(self, obj) -> bool:
        req = self.context.get("request")
        return bool(req and obj.user_id == req.user.pk)


class ClientInvitationSerializer(serializers.ModelSerializer):
    role_label = serializers.CharField(source="get_invited_role_display", read_only=True)
    status = serializers.CharField(source="effective_status", read_only=True)

    class Meta:
        model = ClientInvitation
        fields = ["id", "email", "invited_role", "role_label", "status", "expires_at", "created_at", "accepted_at"]


class MilestoneSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    overdue = serializers.SerializerMethodField()

    class Meta:
        model = ProjectMilestone
        fields = ["id", "title", "description", "status", "status_label", "start_date", "due_date", "completed_at", "display_order", "overdue"]

    def get_overdue(self, obj) -> bool:
        return bool(obj.due_date and obj.status != ProjectMilestone.Status.COMPLETED and obj.due_date < timezone.localdate())


def staff_first_name(user, fallback: str = "Tavqen team") -> str:
    """What clients see of a Tavqen staff member: first name only."""
    return f"{user.first_name} · Tavqen" if user is not None and user.first_name else fallback


class UpdateSerializer(serializers.ModelSerializer):
    author = serializers.SerializerMethodField()
    documents = serializers.SerializerMethodField()

    class Meta:
        model = ProjectUpdate
        fields = ["id", "title", "message", "published_at", "author", "documents"]

    def get_author(self, obj) -> str:
        return staff_first_name(obj.created_by)

    def get_documents(self, obj) -> list[dict]:
        """Only documents the member may open (visible_document_ids from documents_for)."""
        visible = self.context.get("visible_document_ids")
        if visible is None:
            return []
        return [
            {"id": d.pk, "title": d.title, "original_filename": d.original_filename, "size_bytes": d.size_bytes,
             "download_url": f"/api/v1/client/documents/{d.pk}/download/"}
            for d in obj.documents.all() if d.pk in visible
        ]


class ProjectBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClientProject
        fields = ["id", "project_name", "project_code"]


class ClientProjectSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_project_status_display", read_only=True)
    milestones_total = serializers.SerializerMethodField()
    milestones_completed = serializers.SerializerMethodField()
    next_milestone = serializers.SerializerMethodField()
    access = serializers.SerializerMethodField()
    progress = serializers.SerializerMethodField()
    milestones_overdue = serializers.SerializerMethodField()
    client_contact = serializers.SerializerMethodField()

    class Meta:
        model = ClientProject
        fields = [
            "id", "project_name", "project_slug", "project_code", "short_description", "description", "project_status",
            "status_label", "start_date", "estimated_end_date", "actual_end_date", "milestones_total",
            "milestones_completed", "milestones_overdue", "progress", "next_milestone", "access", "client_contact", "updated_at",
        ]

    def get_progress(self, obj) -> int | None:
        """Share of milestones completed (never estimated); 100 for completed projects."""
        if obj.project_status == ClientProject.Status.COMPLETED:
            return 100
        total = len(obj.milestones.all())
        return round(100 * self.get_milestones_completed(obj) / total) if total else None

    def get_milestones_overdue(self, obj) -> int:
        today = timezone.localdate()
        return sum(1 for m in obj.milestones.all() if m.due_date and m.status != ProjectMilestone.Status.COMPLETED and m.due_date < today)

    def get_client_contact(self, obj) -> dict | None:
        u = obj.client_contact
        if u is None or not u.is_active:
            return None
        return {"name": u.get_full_name() or u.first_name or "Tavqen team"}

    def get_access(self, obj) -> str:
        """'full' or 'overview' (read-only summary, e.g. finance contacts)."""
        full = self.context.get("full_access_ids")
        return "full" if full is None or obj.pk in full else "overview"

    def get_milestones_total(self, obj) -> int:
        return len(obj.milestones.all())

    def get_milestones_completed(self, obj) -> int:
        return sum(1 for m in obj.milestones.all() if m.status == ProjectMilestone.Status.COMPLETED)

    def get_next_milestone(self, obj) -> dict | None:
        upcoming = [m for m in obj.milestones.all() if m.status != ProjectMilestone.Status.COMPLETED]
        if not upcoming:
            return None
        m = sorted(upcoming, key=lambda x: (x.due_date is None, x.due_date, x.display_order))[0]
        overdue = bool(m.due_date and m.due_date < timezone.localdate())
        return {"id": m.pk, "title": m.title, "due_date": m.due_date, "status": m.status, "overdue": overdue}


class DocumentClientSerializer(serializers.ModelSerializer):
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    project = ProjectBriefSerializer(read_only=True)
    download_url = serializers.SerializerMethodField()
    uploaded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = ClientDocument
        fields = [
            "id", "title", "description", "category", "category_label", "project", "original_filename", "content_type",
            "size_bytes", "uploaded_at", "version_number", "uploaded_by_name", "download_url",
        ]

    def get_uploaded_by_name(self, obj) -> str:
        return staff_first_name(obj.uploaded_by)

    def get_download_url(self, obj) -> str:
        return f"/api/v1/client/documents/{obj.pk}/download/"


class AttachmentSerializer(serializers.ModelSerializer):
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = SupportAttachment
        fields = ["id", "original_filename", "size_bytes", "content_type", "download_url"]

    def get_download_url(self, obj) -> str:
        prefix = "/api/v1/admin/clients" if self.context.get("staff") else "/api/v1/client"
        return f"{prefix}/support/attachments/{obj.pk}/download/"


class SupportMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    attachments = AttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = SupportMessage
        fields = ["id", "sender_name", "from_staff", "message", "attachments", "created_at"]

    def get_sender_name(self, obj) -> str:
        if obj.from_staff:
            return staff_first_name(obj.sender, "Tavqen support")
        return person(obj.sender)


class TicketClientSerializer(serializers.ModelSerializer):
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    priority_label = serializers.CharField(source="get_priority_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    project = ProjectBriefSerializer(read_only=True)
    created_by_name = serializers.SerializerMethodField()
    can_reopen = serializers.SerializerMethodField()

    class Meta:
        model = SupportTicket
        fields = [
            "id", "ticket_number", "subject", "description", "category", "category_label", "priority", "priority_label",
            "status", "status_label", "project", "created_by_name", "created_at", "last_activity_at", "closed_at", "can_reopen",
        ]

    def get_created_by_name(self, obj) -> str:
        return person(obj.created_by)

    def get_can_reopen(self, obj) -> bool:
        from .services import client_can_reopen

        return client_can_reopen(obj)


class TicketCreateSerializer(serializers.Serializer):
    subject = serializers.CharField(max_length=200)
    description = serializers.CharField(max_length=10_000)
    category = serializers.ChoiceField(choices=SupportTicket.Category.choices, default=SupportTicket.Category.GENERAL)
    priority = serializers.ChoiceField(choices=SupportTicket.Priority.choices, default=SupportTicket.Priority.NORMAL)
    project = serializers.IntegerField(required=False, allow_null=True)


class ApprovalClientSerializer(serializers.ModelSerializer):
    type_label = serializers.CharField(source="get_approval_type_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    project = ProjectBriefSerializer(read_only=True)
    document = serializers.SerializerMethodField()
    milestone = serializers.SerializerMethodField()
    responded_by_name = serializers.SerializerMethodField()
    can_respond = serializers.SerializerMethodField()
    history = serializers.SerializerMethodField()
    requested_by_name = serializers.SerializerMethodField()

    class Meta:
        model = ClientApproval
        fields = [
            "id", "title", "description", "approval_type", "type_label", "status", "status_label", "project", "document",
            "milestone", "requested_at", "requested_by_name", "due_date", "responded_by_name", "responded_at", "response_comment",
            "can_respond", "round", "history",
        ]

    def get_document(self, obj) -> dict | None:
        visible = self.context.get("visible_document_ids")
        if obj.document_id and (visible is None or obj.document_id in visible):
            d = obj.document
            return {"id": obj.document_id, "title": d.title, "version_number": d.version_number, "original_filename": d.original_filename,
                    "download_url": f"/api/v1/client/documents/{obj.document_id}/download/"}
        return None

    def get_requested_by_name(self, obj) -> str:
        return staff_first_name(obj.requested_by)

    def get_history(self, obj) -> list[dict]:
        return [
            {"id": r.pk, "round": r.round, "decision": r.decision, "decision_label": r.get_decision_display(), "comment": r.comment,
             "responded_by_name": person(r.responded_by), "document_version": r.document_version, "created_at": r.created_at}
            for r in obj.responses.all()
        ]

    def get_milestone(self, obj) -> dict | None:
        return {"id": obj.milestone_id, "title": obj.milestone.title} if obj.milestone_id else None

    def get_responded_by_name(self, obj) -> str:
        return person(obj.responded_by) if obj.responded_at else ""

    def get_can_respond(self, obj) -> bool:
        m = self.context.get("membership")
        return bool(m and obj.status == ClientApproval.Status.PENDING and "respond_approvals" in capabilities(m))


class PaymentClientSerializer(serializers.ModelSerializer):
    method_label = serializers.CharField(source="get_payment_method_display", read_only=True)

    class Meta:
        model = ClientPayment
        fields = ["id", "amount", "payment_date", "payment_method", "method_label", "transaction_reference"]


class InvoiceClientSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    project = ProjectBriefSerializer(read_only=True)
    amount_paid = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    balance_due = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)
    payments = PaymentClientSerializer(many=True, read_only=True)
    document = serializers.SerializerMethodField()
    pdf_url = serializers.SerializerMethodField()
    days_overdue = serializers.SerializerMethodField()

    class Meta:
        model = ClientInvoice
        fields = [
            "id", "invoice_number", "project", "issue_date", "due_date", "currency", "subtotal", "tax_amount",
            "total_amount", "amount_paid", "balance_due", "status", "status_label", "is_overdue", "days_overdue", "description",
            "payment_instructions", "document", "pdf_url", "payments",
        ]

    def get_pdf_url(self, obj) -> str:
        return f"/api/v1/client/invoices/{obj.pk}/pdf/"

    def get_days_overdue(self, obj) -> int:
        return (timezone.localdate() - obj.due_date).days if obj.is_overdue else 0

    def get_document(self, obj) -> dict | None:
        visible = self.context.get("visible_document_ids")
        if obj.invoice_document_id and (visible is None or obj.invoice_document_id in visible):
            return {"id": obj.invoice_document_id, "download_url": f"/api/v1/client/documents/{obj.invoice_document_id}/download/"}
        return None


class NotificationSerializer(serializers.ModelSerializer):
    read = serializers.SerializerMethodField()

    class Meta:
        model = ClientNotification
        fields = ["id", "kind", "title", "body", "link", "read", "created_at"]

    def get_read(self, obj) -> bool:
        return obj.read_at is not None


# ===========================================================================
# Staff (Client Management)
# ===========================================================================


def staff_brief(user) -> dict | None:
    return {"id": user.pk, "email": user.email, "name": user.get_full_name() or user.email} if user else None


class StaffOrganizationSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_organization_status_display", read_only=True)
    member_count = serializers.SerializerMethodField()
    project_count = serializers.SerializerMethodField()
    approved_by = serializers.SerializerMethodField()
    created_by = serializers.SerializerMethodField()

    class Meta:
        model = ClientOrganization
        fields = [
            "id", "organization_name", "organization_slug", "organization_type", "primary_contact_name",
            "primary_contact_email", "contact_phone", "website", "billing_address", "country", "organization_status",
            "status_label", "allow_owner_invitations", "internal_notes", "member_count", "project_count", "created_by",
            "approved_by", "approved_at", "created_at", "updated_at",
        ]
        read_only_fields = ["organization_slug", "organization_status", "approved_at", "created_at", "updated_at"]

    def get_member_count(self, obj) -> int:
        return obj.memberships.filter(status=ClientMembership.Status.ACTIVE).count()

    def get_project_count(self, obj) -> int:
        return obj.projects.count()

    def get_approved_by(self, obj):
        return staff_brief(obj.approved_by)

    def get_created_by(self, obj):
        return staff_brief(obj.created_by)


class StaffMembershipSerializer(serializers.ModelSerializer):
    user = serializers.SerializerMethodField()
    organization_name = serializers.CharField(source="organization.organization_name", read_only=True)
    role_label = serializers.CharField(source="get_role_display", read_only=True)
    effective_capabilities = serializers.SerializerMethodField()

    class Meta:
        model = ClientMembership
        fields = [
            "id", "organization", "organization_name", "user", "role", "role_label", "status", "permission_overrides",
            "effective_capabilities", "job_title", "email_verified_at", "joined_at", "updated_at",
        ]
        read_only_fields = ["organization", "email_verified_at", "joined_at", "updated_at"]

    def get_user(self, obj) -> dict:
        u = obj.user
        return {"id": u.pk, "email": u.email, "name": u.get_full_name(), "is_active": u.is_active, "last_login": u.last_login}

    def get_effective_capabilities(self, obj) -> list[str]:
        return sorted(capabilities(obj))

    def validate_permission_overrides(self, value):
        if not isinstance(value, dict) or not all(k in CAPABILITIES and isinstance(v, bool) for k, v in value.items()):
            raise serializers.ValidationError(f"Use true/false values for: {', '.join(CAPABILITIES)}.")
        return value


class StaffInvitationSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="organization.organization_name", read_only=True)
    role_label = serializers.CharField(source="get_invited_role_display", read_only=True)
    status = serializers.CharField(source="effective_status", read_only=True)
    delivery_label = serializers.CharField(source="get_delivery_status_display", read_only=True)
    invited_by = serializers.SerializerMethodField()
    accepted_user_email = serializers.CharField(source="accepted_user.email", read_only=True, default="")

    class Meta:
        model = ClientInvitation
        fields = [
            "id", "organization", "organization_name", "email", "invited_role", "role_label", "status", "delivery_status",
            "delivery_label", "send_count", "last_sent_at", "expires_at", "accepted_at", "accepted_user_email", "revoked_at",
            "invited_by", "invited_by_client", "created_at",
        ]
        read_only_fields = [f for f in fields if f not in {"organization", "email", "invited_role"}]

    def get_invited_by(self, obj):
        return staff_brief(obj.invited_by)


class StaffProjectSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="organization.organization_name", read_only=True)
    status_label = serializers.CharField(source="get_project_status_display", read_only=True)
    member_ids = serializers.SerializerMethodField()
    milestone_count = serializers.SerializerMethodField()
    # Internal: Tavqen staff responsible for the project (drives "assigned only" access).
    assigned_staff = serializers.PrimaryKeyRelatedField(
        many=True, required=False, queryset=User.objects.filter(is_active=True, role__in=sorted(STAFF_ROLES)),
    )
    # Client-facing contact (only the name is shown to the client).
    client_contact = serializers.PrimaryKeyRelatedField(
        required=False, allow_null=True, queryset=User.objects.filter(is_active=True, role__in=sorted(STAFF_ROLES)),
    )

    class Meta:
        model = ClientProject
        fields = [
            "id", "organization", "organization_name", "project_name", "project_slug", "project_code", "short_description",
            "description", "project_status", "status_label", "start_date", "estimated_end_date", "actual_end_date",
            "visibility", "internal_notes", "member_ids", "assigned_staff", "client_contact", "milestone_count", "created_at", "updated_at",
        ]
        read_only_fields = ["project_slug", "created_at", "updated_at"]

    def get_member_ids(self, obj) -> list[int]:
        return [m.membership_id for m in obj.members.all()]

    def get_milestone_count(self, obj) -> int:
        return obj.milestones.count()

    def validate_project_code(self, value):
        return (value or "").strip().upper()

    def validate(self, attrs):
        if self.instance and "organization" in attrs and attrs["organization"] != self.instance.organization:
            raise serializers.ValidationError({"organization": "A project cannot be moved to another organization."})
        start, end = attrs.get("start_date", getattr(self.instance, "start_date", None)), attrs.get("estimated_end_date", getattr(self.instance, "estimated_end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError({"estimated_end_date": "The estimated end date is before the start date."})
        return attrs


class StaffMilestoneSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = ProjectMilestone
        fields = ["id", "project", "title", "description", "status", "status_label", "start_date", "due_date", "completed_at", "display_order", "created_at", "updated_at"]
        read_only_fields = ["completed_at", "created_at", "updated_at"]

    def validate(self, attrs):
        if self.instance and "project" in attrs and attrs["project"] != self.instance.project:
            raise serializers.ValidationError({"project": "A milestone cannot be moved to another project."})
        return attrs


class StaffUpdateSerializer(serializers.ModelSerializer):
    author = serializers.SerializerMethodField()
    documents = serializers.PrimaryKeyRelatedField(many=True, required=False, queryset=ClientDocument.objects.filter(is_current=True))
    document_details = serializers.SerializerMethodField()

    class Meta:
        model = ProjectUpdate
        fields = ["id", "project", "title", "message", "visibility", "published_at", "author", "documents", "document_details", "created_at", "updated_at"]
        read_only_fields = ["visibility", "published_at", "created_at", "updated_at"]

    def get_author(self, obj):
        return staff_brief(obj.created_by)

    def get_document_details(self, obj) -> list[dict]:
        return [{"id": d.pk, "title": d.title, "visibility": d.visibility, "visibility_label": d.get_visibility_display()} for d in obj.documents.all()]

    def validate(self, attrs):
        if self.instance and "project" in attrs and attrs["project"] != self.instance.project:
            raise serializers.ValidationError({"project": "An update cannot be moved to another project."})
        project = attrs.get("project", getattr(self.instance, "project", None))
        for d in attrs.get("documents", []):
            if project is None or d.organization_id != project.organization_id or (d.project_id and d.project_id != project.pk):
                raise serializers.ValidationError({"documents": "Attach documents of this project or its organization only."})
        return attrs


class StaffDocumentSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="organization.organization_name", read_only=True)
    project_name = serializers.CharField(source="project.project_name", read_only=True, default="")
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    visibility_label = serializers.CharField(source="get_visibility_display", read_only=True)
    uploaded_by = serializers.SerializerMethodField()
    file = serializers.FileField(write_only=True, required=False)
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = ClientDocument
        fields = [
            "id", "organization", "organization_name", "project", "project_name", "title", "description", "category",
            "category_label", "visibility", "visibility_label", "file", "original_filename", "content_type", "size_bytes",
            "previous_version", "is_current", "version_number", "uploaded_by", "uploaded_at", "updated_at", "download_url",
        ]
        read_only_fields = ["original_filename", "content_type", "size_bytes", "previous_version", "is_current", "version_number", "uploaded_at", "updated_at"]

    def get_uploaded_by(self, obj):
        return staff_brief(obj.uploaded_by)

    def get_download_url(self, obj) -> str:
        return f"/api/v1/admin/clients/documents/{obj.pk}/download/"

    def validate_file(self, upload):
        from .services import validate_upload

        name, ctype = validate_upload(upload, settings.CLIENT_DOCUMENT_MAX_BYTES)
        self._file_meta = {"original_filename": name, "content_type": ctype, "size_bytes": upload.size}
        return upload

    def validate(self, attrs):
        org = attrs.get("organization", getattr(self.instance, "organization", None))
        project = attrs.get("project", getattr(self.instance, "project", None))
        if self.instance is None and "file" not in attrs:
            raise serializers.ValidationError({"file": "Choose a file to upload."})
        if self.instance and "organization" in attrs and attrs["organization"] != self.instance.organization:
            raise serializers.ValidationError({"organization": "A document cannot be moved to another organization."})
        if project is not None and project.organization_id != getattr(org, "pk", None):
            raise serializers.ValidationError({"project": "That project belongs to a different organization."})
        visibility = attrs.get("visibility", getattr(self.instance, "visibility", ClientDocument.Visibility.STAFF))
        if visibility == ClientDocument.Visibility.PROJECT and project is None:
            raise serializers.ValidationError({"visibility": "“Members of the project” needs a project."})
        if "file" in attrs:
            attrs.update(getattr(self, "_file_meta", {}))
        return attrs


class StaffTicketSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="organization.organization_name", read_only=True)
    project_name = serializers.CharField(source="project.project_name", read_only=True, default="")
    created_by = serializers.SerializerMethodField()
    assigned_to_detail = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = SupportTicket
        fields = [
            "id", "ticket_number", "organization", "organization_name", "project", "project_name", "subject", "description",
            "category", "priority", "status", "status_label", "created_by", "assigned_to", "assigned_to_detail",
            "created_at", "updated_at", "last_activity_at", "closed_at",
        ]
        read_only_fields = [
            "ticket_number", "organization", "project", "subject", "description", "category", "created_at", "updated_at",
            "last_activity_at", "closed_at",
        ]

    def get_created_by(self, obj):
        return staff_brief(obj.created_by)

    def get_assigned_to_detail(self, obj):
        return staff_brief(obj.assigned_to)

    def validate_assigned_to(self, value):
        if value is not None and not has_perm(value, "client_support.edit"):
            raise serializers.ValidationError("Assign tickets to a Tavqen staff member who handles support.")
        return value


class StaffMessageSerializer(serializers.ModelSerializer):
    sender = serializers.SerializerMethodField()
    attachments = serializers.SerializerMethodField()

    class Meta:
        model = SupportMessage
        fields = ["id", "sender", "from_staff", "is_internal", "message", "attachments", "created_at"]

    def get_sender(self, obj):
        return staff_brief(obj.sender)

    def get_attachments(self, obj):
        return AttachmentSerializer(obj.attachments.all(), many=True, context={"staff": True}).data


class StaffApprovalSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="organization.organization_name", read_only=True)
    project_name = serializers.CharField(source="project.project_name", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    requested_by = serializers.SerializerMethodField()
    responded_by = serializers.SerializerMethodField()
    history = serializers.SerializerMethodField()
    document_title = serializers.CharField(source="document.title", read_only=True, default="")

    class Meta:
        model = ClientApproval
        fields = [
            "id", "organization", "organization_name", "project", "project_name", "title", "description", "approval_type",
            "document", "document_title", "milestone", "status", "status_label", "due_date", "requested_by", "requested_at", "responded_by",
            "responded_at", "response_comment", "cancelled_at", "round", "history",
        ]
        read_only_fields = ["organization", "status", "requested_at", "responded_at", "response_comment", "cancelled_at", "round"]

    def get_history(self, obj) -> list[dict]:
        return [
            {"id": r.pk, "round": r.round, "decision": r.decision, "decision_label": r.get_decision_display(), "comment": r.comment,
             "responded_by": {"name": person(r.responded_by), "email": r.responded_by.email} if r.responded_by else None,
             "document": r.document_id, "document_version": r.document_version, "created_at": r.created_at}
            for r in obj.responses.all()
        ]

    def get_requested_by(self, obj):
        return staff_brief(obj.requested_by)

    def get_responded_by(self, obj):
        return {"name": person(obj.responded_by), "email": obj.responded_by.email} if obj.responded_by else None

    def validate(self, attrs):
        if self.instance is not None:
            raise serializers.ValidationError("An approval request cannot be edited after it is issued. Cancel it and create a new one.")
        project = attrs["project"]
        doc, milestone = attrs.get("document"), attrs.get("milestone")
        if doc is not None and doc.organization_id != project.organization_id:
            raise serializers.ValidationError({"document": "That document belongs to a different organization."})
        if doc is not None and doc.visibility == ClientDocument.Visibility.STAFF:
            raise serializers.ValidationError({"document": "Share the document with the client before asking them to approve it."})
        if doc is not None and not doc.is_current:
            raise serializers.ValidationError({"document": "Choose the current version of the document."})
        if doc is not None and doc.project_id and doc.project_id != project.pk:
            raise serializers.ValidationError({"document": "That document belongs to another project."})
        if milestone is not None and milestone.project_id != project.pk:
            raise serializers.ValidationError({"milestone": "That milestone belongs to another project."})
        attrs["organization"] = project.organization
        return attrs


class StaffPaymentSerializer(serializers.ModelSerializer):
    method_label = serializers.CharField(source="get_payment_method_display", read_only=True)
    recorded_by = serializers.SerializerMethodField()

    class Meta:
        model = ClientPayment
        fields = ["id", "invoice", "amount", "payment_date", "payment_method", "method_label", "transaction_reference", "notes", "recorded_by", "created_at"]
        read_only_fields = ["invoice", "created_at"]

    def get_recorded_by(self, obj):
        return staff_brief(obj.recorded_by)

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Enter the amount actually received.")
        return value

    def validate_payment_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("A payment cannot be recorded in the future.")
        return value


class StaffInvoiceSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="organization.organization_name", read_only=True)
    project_name = serializers.CharField(source="project.project_name", read_only=True, default="")
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    amount_paid = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    balance_due = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)
    payments = StaffPaymentSerializer(many=True, read_only=True)
    invoice_number = serializers.CharField(max_length=40, required=False, allow_blank=True)

    class Meta:
        model = ClientInvoice
        fields = [
            "id", "organization", "organization_name", "project", "project_name", "invoice_number", "issue_date", "due_date",
            "currency", "subtotal", "tax_amount", "total_amount", "amount_paid", "balance_due", "status", "status_label",
            "is_overdue", "description", "payment_instructions", "internal_notes", "invoice_document", "issued_at", "payments", "created_at", "updated_at",
        ]
        read_only_fields = ["total_amount", "status", "issued_at", "created_at", "updated_at"]

    LOCKED_AFTER_ISSUE = {"organization", "project", "invoice_number", "issue_date", "currency", "subtotal", "tax_amount"}

    def validate_currency(self, value):
        value = (value or "").strip().upper()
        if len(value) != 3 or not value.isalpha():
            raise serializers.ValidationError("Use a 3-letter currency code such as USD, EUR or INR.")
        return value

    def validate(self, attrs):
        inst = self.instance
        if inst is not None and inst.status != ClientInvoice.Status.DRAFT:
            locked = sorted(k for k in attrs if k in self.LOCKED_AFTER_ISSUE and attrs[k] != getattr(inst, k))
            if locked:
                raise serializers.ValidationError(f"Issued invoices cannot change {', '.join(locked)}. Cancel it and issue a new one.")
        org = attrs.get("organization", getattr(inst, "organization", None))
        project = attrs.get("project", getattr(inst, "project", None))
        doc = attrs.get("invoice_document", getattr(inst, "invoice_document", None))
        if project is not None and project.organization_id != org.pk:
            raise serializers.ValidationError({"project": "That project belongs to a different organization."})
        if doc is not None and doc.organization_id != org.pk:
            raise serializers.ValidationError({"invoice_document": "That document belongs to a different organization."})
        number = (attrs.get("invoice_number") or "").strip()
        if "invoice_number" in attrs:
            if number and ClientInvoice.objects.filter(invoice_number__iexact=number).exclude(pk=getattr(inst, "pk", None)).exists():
                raise serializers.ValidationError({"invoice_number": "This invoice number is already used."})
            attrs["invoice_number"] = number
        issue, due = attrs.get("issue_date", getattr(inst, "issue_date", None)), attrs.get("due_date", getattr(inst, "due_date", None))
        if issue and due and due < issue:
            raise serializers.ValidationError({"due_date": "The due date is before the issue date."})
        subtotal = attrs.get("subtotal", getattr(inst, "subtotal", Decimal("0")))
        tax = attrs.get("tax_amount", getattr(inst, "tax_amount", Decimal("0")))
        if subtotal < 0 or tax < 0:
            raise serializers.ValidationError("Amounts cannot be negative.")
        attrs["total_amount"] = (subtotal + tax).quantize(Decimal("0.01"))
        return attrs


def staff_users_queryset():
    """Staff who can be assigned support tickets."""
    return users_with_queryset("client_support.edit")


class ProjectMemberSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClientProjectMember
        fields = ["id", "project", "membership", "created_at"]


