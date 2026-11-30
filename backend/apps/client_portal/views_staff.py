"""Client Management API for Tavqen staff (/api/v1/admin/clients/...).

Access per resource and action (apps.core.access: client_organizations.*, client_projects.*,
client_invoices.*, ...). Staff with "view assigned only" access get querysets limited to the
client projects they are assigned to, so other ids return 404. Every write is audited."""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Count, ProtectedError, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import AuditLog
from apps.cms.serializers import AuditLogSerializer
from apps.accounts.models import User
from apps.core.access import STAFF_ROLES, ResourcePermission, can_view, has_full_view, has_perm

from . import services
from .pdf import pdf_response
from .models import (
    ClientApproval,
    ClientDocument,
    ClientInvitation,
    ClientInvoice,
    ClientMembership,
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
from .permissions import (
    CAPABILITIES,
    ROLE_DEFAULTS,
    IsClientStaff,
    assigned_projects,
    documents_for,
    scope_by_project,
    tickets_for,
)
from .serializers import (
    StaffApprovalSerializer,
    StaffDocumentSerializer,
    StaffInvitationSerializer,
    StaffInvoiceSerializer,
    StaffMembershipSerializer,
    StaffMessageSerializer,
    StaffMilestoneSerializer,
    StaffOrganizationSerializer,
    StaffPaymentSerializer,
    StaffProjectSerializer,
    StaffTicketSerializer,
    StaffUpdateSerializer,
    staff_users_queryset,
)
from .throttles import ClientInviteSendThrottle
from .views_client import OPEN_TICKET_STATUSES, _save_attachments


def _changes(serializer) -> dict:
    out = {}
    for k, v in serializer.validated_data.items():
        if k in {"file", "internal_notes", "notes"}:
            out[k] = "updated"
            continue
        old = getattr(serializer.instance, k, None) if serializer.instance is not None else None
        if old != v:
            out[k] = v if isinstance(v, (int, bool, type(None))) else str(v)[:200]
    return out


class ScopedMixin:
    """Applies the "assigned client projects only" scope of ``permission_resource``.

    ``scope_field`` is the project relation ("project", or "pk" for projects themselves).
    """

    scope_field = "project"

    def get_queryset(self):
        return scope_by_project(self.request.user, self.permission_resource, super().get_queryset(), self.scope_field)

    def check_project_scope(self, serializer):
        """Assigned-only staff may only attach records to their own assigned projects."""
        if self.scope_field == "pk" or has_full_view(self.request.user, self.permission_resource):
            return
        project = serializer.validated_data.get("project", getattr(serializer.instance, "project", None))
        if project is None or not assigned_projects(self.request.user).filter(pk=project.pk).exists():
            raise ValidationError({"project": "Choose one of the client projects assigned to you."})


class StaffViewSet(ScopedMixin, viewsets.ModelViewSet):
    permission_classes = [ResourcePermission]
    permission_resource = ""
    resource = "client"
    creator_field = "created_by"
    scoped = False

    def get_queryset(self):
        if not self.scoped:
            return super(ScopedMixin, self).get_queryset()
        return super().get_queryset()

    def perform_create(self, serializer):
        if self.scoped:
            self.check_project_scope(serializer)
        with transaction.atomic():
            changes = _changes(serializer)
            extra = {self.creator_field: self.request.user} if self.creator_field else {}
            obj = serializer.save(**extra)
            services.audit(self.request, AuditLog.Action.CREATE, self.resource, obj, changes)

    def perform_update(self, serializer):
        if self.scoped:
            self.check_project_scope(serializer)
        with transaction.atomic():
            changes = _changes(serializer)
            obj = serializer.save()
            services.audit(self.request, AuditLog.Action.UPDATE, self.resource, obj, changes)

    def perform_destroy(self, instance):
        try:
            with transaction.atomic():
                services.audit(self.request, AuditLog.Action.DELETE, self.resource, instance)
                instance.delete()
        except ProtectedError as exc:
            raise ValidationError("This record has related history (documents, tickets, approvals or invoices) and cannot be deleted.") from exc


# ---------------------------------------------------------------------------
# Organizations, memberships, invitations
# ---------------------------------------------------------------------------


class OrganizationAdminViewSet(StaffViewSet):
    queryset = ClientOrganization.objects.select_related("created_by", "approved_by")
    serializer_class = StaffOrganizationSerializer
    permission_resource = "client_organizations"
    permission_actions = {"approve": "approve", "suspend": "approve", "reactivate": "approve", "archive": "approve"}
    resource = "client-organization"
    filterset_fields = ["organization_status", "organization_type"]
    search_fields = ["organization_name", "primary_contact_name", "primary_contact_email"]
    ordering_fields = ["organization_name", "created_at"]
    http_method_names = ["get", "post", "patch", "put", "head", "options"]  # archived, never deleted

    def _set_status(self, request, new_status: str, allowed_from: set[str]):
        org = self.get_object()
        if org.organization_status not in allowed_from:
            raise ValidationError({"organization_status": f"Cannot change a {org.get_organization_status_display().lower()} organization to that status."})
        old = org.organization_status
        org.organization_status = new_status
        fields = ["organization_status", "updated_at"]
        if new_status == ClientOrganization.Status.ACTIVE and org.approved_at is None:
            org.approved_by, org.approved_at = request.user, timezone.now()
            fields += ["approved_by", "approved_at"]
        org.save(update_fields=fields)
        services.audit(request, AuditLog.Action.UPDATE, self.resource, org, {"organization_status": [old, new_status]})
        return Response(self.get_serializer(org).data)

    S = ClientOrganization.Status

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._set_status(request, self.S.ACTIVE, {self.S.PENDING})

    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        return self._set_status(request, self.S.SUSPENDED, {self.S.ACTIVE})

    @action(detail=True, methods=["post"])
    def reactivate(self, request, pk=None):
        return self._set_status(request, self.S.ACTIVE, {self.S.SUSPENDED, self.S.ARCHIVED})

    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        return self._set_status(request, self.S.ARCHIVED, {self.S.PENDING, self.S.ACTIVE, self.S.SUSPENDED})


class MembershipAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    queryset = ClientMembership.objects.select_related("user", "organization")
    serializer_class = StaffMembershipSerializer
    permission_classes = [ResourcePermission]
    permission_resource = "client_users"
    filterset_fields = ["organization", "status", "role"]
    search_fields = ["user__email", "user__first_name", "user__last_name", "organization__organization_name"]

    def perform_update(self, serializer):
        changes = _changes(serializer)
        obj = serializer.save()
        services.audit(self.request, AuditLog.Action.UPDATE, "client-membership", obj, changes)


class InvitationAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = ClientInvitation.objects.select_related("organization", "invited_by", "accepted_user")
    serializer_class = StaffInvitationSerializer
    permission_classes = [ResourcePermission]
    permission_resource = "client_invitations"
    permission_actions = {"create": "send", "resend": "send", "revoke": "send"}
    filterset_fields = ["organization", "status", "invited_role"]
    search_fields = ["email", "organization__organization_name"]

    def get_throttles(self):
        if self.action in {"create", "resend"}:
            return [ClientInviteSendThrottle()]
        return super().get_throttles()

    def list(self, request, *args, **kwargs):
        services.expire_stale()
        return super().list(request, *args, **kwargs)

    def create(self, request):
        s = StaffInvitationSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        inv, delivery = services.create_invitation(
            request=request, organization=s.validated_data["organization"], email=s.validated_data["email"],
            role=s.validated_data["invited_role"], by_client=False,
        )
        return Response({**StaffInvitationSerializer(inv).data, **delivery}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def resend(self, request, pk=None):
        inv = self.get_object()
        delivery = services.resend_invitation(request=request, invitation=inv)
        inv.refresh_from_db()
        return Response({**StaffInvitationSerializer(inv).data, **delivery})

    @action(detail=True, methods=["post"])
    def revoke(self, request, pk=None):
        inv = self.get_object()
        services.revoke_invitation(request=request, invitation=inv)
        inv.refresh_from_db()
        return Response(StaffInvitationSerializer(inv).data)


# ---------------------------------------------------------------------------
# Projects, milestones, updates
# ---------------------------------------------------------------------------


class ProjectAdminViewSet(StaffViewSet):
    queryset = ClientProject.objects.select_related("organization", "client_contact").prefetch_related("members", "assigned_staff")
    serializer_class = StaffProjectSerializer
    permission_resource = "client_projects"
    scoped, scope_field = True, "pk"
    resource = "client-project"
    filterset_fields = ["organization", "project_status", "visibility"]
    search_fields = ["project_name", "project_code", "organization__organization_name"]
    ordering_fields = ["created_at", "project_name", "estimated_end_date"]

    @action(detail=True, methods=["post"])
    def members(self, request, pk=None):
        """Replace the list of client members with access to this project."""
        project = self.get_object()
        ids = request.data.get("membership_ids", [])
        if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
            raise ValidationError({"membership_ids": "Send a list of membership ids."})
        valid = set(ClientMembership.objects.filter(pk__in=ids, organization=project.organization).values_list("pk", flat=True))
        if len(valid) != len(set(ids)):
            raise ValidationError({"membership_ids": "Only members of this project's organization can be added."})
        with transaction.atomic():
            ClientProjectMember.objects.filter(project=project).exclude(membership_id__in=valid).delete()
            existing = set(ClientProjectMember.objects.filter(project=project).values_list("membership_id", flat=True))
            ClientProjectMember.objects.bulk_create(
                [ClientProjectMember(project=project, membership_id=i, added_by=request.user) for i in valid - existing]
            )
            services.audit(request, AuditLog.Action.UPDATE, self.resource, project, {"members": sorted(valid)})
        project.refresh_from_db()
        return Response(self.get_serializer(project).data)


def _notify_project(request, project: ClientProject, *, kind: str, title: str, dedupe: str, link: str | None = None, capability: str | None = None):
    if project.visibility != ClientProject.Visibility.CLIENT:
        return
    services.notify_members(
        project.organization, services.audience(project.organization, project=project, capability=capability),
        kind=kind, title=title, link=link or f"/client/projects/{project.pk}", dedupe=dedupe,
    )


class MilestoneAdminViewSet(StaffViewSet):
    queryset = ProjectMilestone.objects.select_related("project__organization")
    serializer_class = StaffMilestoneSerializer
    permission_resource = "client_projects"
    permission_actions = {"create": "edit", "destroy": "edit"}  # milestones are part of a project
    scoped = True
    resource = "client-milestone"
    creator_field = ""
    filterset_fields = ["project", "status"]

    def _sync_completed(self, obj: ProjectMilestone, old_status: str | None):
        if obj.status == ProjectMilestone.Status.COMPLETED and obj.completed_at is None:
            obj.completed_at = timezone.now()
            obj.save(update_fields=["completed_at"])
        elif obj.status != ProjectMilestone.Status.COMPLETED and obj.completed_at is not None:
            obj.completed_at = None
            obj.save(update_fields=["completed_at"])
        if old_status != obj.status:
            _notify_project(self.request, obj.project, kind="milestone_changed",
                            title=f"Milestone {obj.get_status_display().lower()}: {obj.title}",
                            dedupe=f"milestone:{obj.pk}:{obj.status}")

    def perform_create(self, serializer):
        super().perform_create(serializer)
        self._sync_completed(serializer.instance, None)

    def perform_update(self, serializer):
        old = serializer.instance.status
        super().perform_update(serializer)
        self._sync_completed(serializer.instance, old)


class UpdateAdminViewSet(StaffViewSet):
    queryset = ProjectUpdate.objects.select_related("project__organization", "created_by").prefetch_related("documents")
    serializer_class = StaffUpdateSerializer
    permission_resource = "client_projects"
    permission_actions = {"create": "edit", "destroy": "edit"}  # updates are part of a project
    scoped = True
    resource = "client-update"
    filterset_fields = ["project", "visibility"]

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        upd = self.get_object()
        if upd.visibility != ProjectUpdate.Visibility.CLIENT:
            upd.visibility, upd.published_at = ProjectUpdate.Visibility.CLIENT, timezone.now()
            upd.save(update_fields=["visibility", "published_at", "updated_at"])
            services.audit(request, AuditLog.Action.PUBLISH, self.resource, upd)
            _notify_project(request, upd.project, kind="project_update", title=f"New update on {upd.project.project_name}", dedupe=f"update:{upd.pk}")
        return Response(self.get_serializer(upd).data)

    @action(detail=True, methods=["post"])
    def unpublish(self, request, pk=None):
        upd = self.get_object()
        upd.visibility = ProjectUpdate.Visibility.INTERNAL
        upd.save(update_fields=["visibility", "updated_at"])
        services.audit(request, AuditLog.Action.UNPUBLISH, self.resource, upd)
        return Response(self.get_serializer(upd).data)


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------


def _notify_document(doc: ClientDocument):
    if doc.visibility == ClientDocument.Visibility.STAFF or not doc.is_current:
        return
    members = [m for m in services.audience(doc.organization) if documents_for(m).filter(pk=doc.pk).exists()]
    services.notify_members(doc.organization, members, kind="document_shared", title=f"New document shared: {doc.title}",
                            link="/client/documents", dedupe=f"document:{doc.pk}")


class DocumentAdminViewSet(StaffViewSet):
    queryset = ClientDocument.objects.select_related("organization", "project", "uploaded_by")
    serializer_class = StaffDocumentSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    permission_resource = "client_documents"
    permission_actions = {"new_version": "create"}
    scoped = True
    resource = "client-document"
    creator_field = "uploaded_by"
    filterset_fields = ["organization", "project", "category", "visibility", "is_current"]
    search_fields = ["title", "original_filename", "organization__organization_name"]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == "list" and self.request.query_params.get("is_current") is None:
            qs = qs.filter(is_current=True)
        return qs

    def perform_create(self, serializer):
        super().perform_create(serializer)
        _notify_document(serializer.instance)

    def perform_update(self, serializer):
        if "file" in serializer.validated_data:
            raise ValidationError({"file": "Use “Upload new version” to replace the file."})
        super().perform_update(serializer)
        _notify_document(serializer.instance)

    def perform_destroy(self, instance):
        if ClientApproval.objects.filter(document=instance).exists() or ClientInvoice.objects.filter(invoice_document=instance).exists():
            raise ValidationError("This document is part of an approval or invoice record and cannot be deleted. Change its visibility instead.")
        if instance.previous_version_id or ClientDocument.objects.filter(previous_version=instance).exists():
            raise ValidationError("This document has version history and cannot be deleted. Change its visibility instead.")
        storage, name = instance.file.storage, instance.file.name
        super().perform_destroy(instance)
        if name:
            storage.delete(name)

    @action(detail=True, methods=["post"], url_path="new-version")
    def new_version(self, request, pk=None):
        """Upload a replacement; the previous file stays in history (not shown to clients)."""
        old = self.get_object()  # scoped queryset: only documents the user can see
        upload = request.FILES.get("file")
        if upload is None:
            raise ValidationError({"file": "Choose a file to upload."})

        name, ctype = services.validate_upload(upload, settings.CLIENT_DOCUMENT_MAX_BYTES)
        with transaction.atomic():
            new = ClientDocument.objects.create(
                organization=old.organization, project=old.project, title=old.title, description=old.description,
                category=old.category, visibility=old.visibility, file=upload, original_filename=name, content_type=ctype,
                size_bytes=upload.size, previous_version=old, uploaded_by=request.user, version_number=old.version_number + 1,
            )
            old.is_current = False
            old.save(update_fields=["is_current", "updated_at"])
            ClientApproval.objects.filter(document=old, status=ClientApproval.Status.PENDING).update(document=new)
            ClientInvoice.objects.filter(invoice_document=old).update(invoice_document=new)
            services.audit(request, AuditLog.Action.CREATE, self.resource, new, {"new_version_of": old.pk, "version": new.version_number})
        _notify_document(new)
        return Response(self.get_serializer(new).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        doc, chain = self.get_object(), []
        cursor = doc.previous_version
        while cursor is not None and len(chain) < 50:
            chain.append(cursor)
            cursor = cursor.previous_version
        return Response(self.get_serializer(chain, many=True).data)

    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        doc = self.get_object()
        return services.file_response(doc.file, doc.original_filename, doc.content_type)


# ---------------------------------------------------------------------------
# Support
# ---------------------------------------------------------------------------


class TicketAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    queryset = SupportTicket.objects.select_related("organization", "project", "created_by", "assigned_to")
    serializer_class = StaffTicketSerializer
    permission_classes = [ResourcePermission]
    permission_resource = "client_support"
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    filterset_fields = ["organization", "status", "priority", "category", "assigned_to", "project"]
    search_fields = ["ticket_number", "subject", "organization__organization_name"]
    ordering_fields = ["last_activity_at", "created_at", "priority"]

    def retrieve(self, request, *args, **kwargs):
        ticket = self.get_object()
        msgs = ticket.messages.select_related("sender").prefetch_related("attachments")
        return Response({**self.get_serializer(ticket).data, "messages": StaffMessageSerializer(msgs, many=True).data})

    def perform_update(self, serializer):
        old = serializer.instance.status
        new = serializer.validated_data.get("status", old)
        services.check_ticket_transition(old, new)
        changes = _changes(serializer)
        with transaction.atomic():
            obj = serializer.save()
            services.apply_ticket_status(obj, obj.status)
            if old != obj.status:
                obj.last_activity_at = timezone.now()
            obj.save(update_fields=["closed_at", "last_activity_at"])
            services.audit(self.request, AuditLog.Action.UPDATE, "client-ticket", obj, changes)
        if old != obj.status:
            self._notify(obj, f"Support request {obj.ticket_number} is now {obj.get_status_display().lower()}",
                         f"ticket_status:{obj.pk}:{obj.status}:{timezone.now():%Y%m%d%H%M%S}")

    def _notify(self, ticket: SupportTicket, title: str, dedupe: str):
        members = [m for m in services.audience(ticket.organization) if tickets_for(m).filter(pk=ticket.pk).exists()]
        services.notify_members(ticket.organization, members, kind="support_response", title=title,
                                link=f"/client/support/{ticket.pk}", dedupe=dedupe)

    @action(detail=True, methods=["post"])
    def reply(self, request, pk=None):
        ticket = self.get_object()
        text = str(request.data.get("message", "")).strip()
        internal = str(request.data.get("is_internal", "")).lower() in {"1", "true", "yes", "on"}
        if not text:
            raise ValidationError({"message": "Write a message."})
        if not internal and request.data.get("status"):
            services.check_ticket_transition(ticket.status, request.data["status"])
        with transaction.atomic():
            msg = SupportMessage.objects.create(ticket=ticket, sender=request.user, from_staff=True, is_internal=internal, message=text[:10_000])
            _save_attachments(request, msg)
            if not internal:
                default = ticket.status if ticket.status == SupportTicket.Status.CLOSED else SupportTicket.Status.WAITING_FOR_CLIENT
                new_status = request.data.get("status") or default
                services.check_ticket_transition(ticket.status, new_status)
                services.apply_ticket_status(ticket, new_status)
                ticket.last_activity_at = timezone.now()
                if ticket.assigned_to_id is None:
                    ticket.assigned_to = request.user
                ticket.save(update_fields=["status", "closed_at", "last_activity_at", "assigned_to", "updated_at"])
            services.audit(request, AuditLog.Action.UPDATE, "client-ticket", ticket, {"event": "internal_note" if internal else "staff_reply"})
        if not internal:
            self._notify(ticket, f"Tavqen replied to {ticket.ticket_number}", f"ticket_reply:{msg.pk}")
        return Response(StaffMessageSerializer(msg).data, status=status.HTTP_201_CREATED)


class StaffAttachmentDownloadView(APIView):
    permission_classes = [ResourcePermission]
    permission_resource = "client_support"

    def get(self, request, pk: int):
        att = get_object_or_404(SupportAttachment, pk=pk)
        return services.file_response(att.file, att.original_filename, att.content_type)


# ---------------------------------------------------------------------------
# Approvals
# ---------------------------------------------------------------------------


class ApprovalAdminViewSet(ScopedMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    queryset = ClientApproval.objects.select_related("organization", "project", "requested_by", "responded_by", "document").prefetch_related(
        "responses__responded_by")
    serializer_class = StaffApprovalSerializer
    permission_classes = [ResourcePermission]
    permission_resource = "client_approvals"
    permission_actions = {"resubmit": "create", "cancel": "edit"}
    filterset_fields = ["organization", "project", "status", "approval_type"]
    search_fields = ["title", "project__project_name", "organization__organization_name"]

    def perform_create(self, serializer):
        self.check_project_scope(serializer)
        obj = serializer.save(requested_by=self.request.user)
        services.audit(self.request, AuditLog.Action.CREATE, "client-approval", obj, {"title": obj.title, "project": obj.project_id})
        _notify_project(self.request, obj.project, kind="approval_requested", title=f"Approval requested: {obj.title}",
                        dedupe=f"approval:{obj.pk}", link=f"/client/approvals?focus={obj.pk}", capability="respond_approvals")

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        obj = self.get_object()
        updated = ClientApproval.objects.filter(pk=obj.pk, status=ClientApproval.Status.PENDING).update(
            status=ClientApproval.Status.CANCELLED, cancelled_at=timezone.now()
        )
        if updated != 1:
            raise ValidationError({"status": "Only pending requests can be cancelled."})
        obj.refresh_from_db()
        services.audit(request, AuditLog.Action.UPDATE, "client-approval", obj, {"status": "CANCELLED"})
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    def resubmit(self, request, pk=None):
        """Start a new round after the client requested changes (history is kept)."""
        obj = self.get_object()
        doc = None
        if request.data.get("document"):
            doc = get_object_or_404(scope_by_project(request.user, "client_documents", ClientDocument.objects.all()), pk=request.data["document"])
        message = str(request.data.get("message", "")).strip()[:2000]
        obj = services.resubmit_approval(request=request, approval=obj, message=message, document=doc)
        _notify_project(request, obj.project, kind="approval_requested", title=f"Approval requested again: {obj.title}",
                        dedupe=f"approval:{obj.pk}:{obj.round}", link=f"/client/approvals?focus={obj.pk}", capability="respond_approvals")
        return Response(self.get_serializer(obj).data)


# ---------------------------------------------------------------------------
# Invoices & payments
# ---------------------------------------------------------------------------


def _next_invoice_number() -> str:
    year = timezone.localdate().year
    n = ClientInvoice.objects.filter(invoice_number__startswith=f"INV-{year}-").count() + 1
    while ClientInvoice.objects.filter(invoice_number=f"INV-{year}-{n:04d}").exists():
        n += 1
    return f"INV-{year}-{n:04d}"


def _sync_payment_status(invoice: ClientInvoice) -> None:
    """Derive the status from payments actually recorded by staff."""
    if invoice.status in {ClientInvoice.Status.DRAFT, ClientInvoice.Status.CANCELLED}:
        return
    paid = invoice.amount_paid
    if paid >= invoice.total_amount and invoice.total_amount > 0:
        new = ClientInvoice.Status.PAID
    elif paid > 0:
        new = ClientInvoice.Status.PARTIALLY_PAID
    else:
        new = ClientInvoice.Status.OVERDUE if invoice.status == ClientInvoice.Status.OVERDUE else ClientInvoice.Status.ISSUED
    if new != invoice.status:
        invoice.status = new
        invoice.save(update_fields=["status", "updated_at"])


class InvoiceAdminViewSet(StaffViewSet):
    queryset = ClientInvoice.objects.select_related("organization", "project").prefetch_related("payments__recorded_by")
    serializer_class = StaffInvoiceSerializer
    permission_resource = "client_invoices"
    # Issuing makes an invoice visible to the client; payments and status changes are edits.
    permission_actions = {"issue": "send", "cancel": "edit", "mark_overdue": "edit", "payments": "edit", "delete_payment": "edit"}
    resource = "client-invoice"
    filterset_fields = ["organization", "project", "status", "currency"]
    search_fields = ["invoice_number", "organization__organization_name"]
    ordering_fields = ["issue_date", "due_date", "created_at", "total_amount"]

    def perform_create(self, serializer):
        if not serializer.validated_data.get("invoice_number"):
            serializer.validated_data["invoice_number"] = _next_invoice_number()
        if not serializer.validated_data.get("payment_instructions"):
            serializer.validated_data["payment_instructions"] = settings.CLIENT_DEFAULT_PAYMENT_INSTRUCTIONS
        super().perform_create(serializer)

    @action(detail=True, methods=["get"])
    def pdf(self, request, pk=None):
        return pdf_response(self.get_object())

    def perform_destroy(self, instance):
        if instance.status != ClientInvoice.Status.DRAFT:
            raise ValidationError("Only draft invoices can be deleted. Cancel issued invoices instead.")
        super().perform_destroy(instance)

    @action(detail=True, methods=["post"])
    def issue(self, request, pk=None):
        inv = self.get_object()
        if inv.status != ClientInvoice.Status.DRAFT:
            raise ValidationError({"status": "Only draft invoices can be issued."})
        if inv.total_amount <= 0:
            raise ValidationError({"subtotal": "Enter the invoice amount before issuing it."})
        inv.status = ClientInvoice.Status.ISSUED
        inv.issued_at = timezone.now()
        inv.issue_date = inv.issue_date or timezone.localdate()
        inv.save(update_fields=["status", "issued_at", "issue_date", "updated_at"])
        services.audit(request, AuditLog.Action.PUBLISH, self.resource, inv, {"status": "ISSUED", "total": str(inv.total_amount)})
        services.notify_members(inv.organization, services.audience(inv.organization, capability="view_invoices"),
                                kind="invoice_issued", title=f"Invoice {inv.invoice_number} issued", link=f"/client/invoices/{inv.pk}",
                                dedupe=f"invoice:{inv.pk}")
        return Response(self.get_serializer(inv).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        inv = self.get_object()
        if inv.status in {ClientInvoice.Status.PAID, ClientInvoice.Status.CANCELLED}:
            raise ValidationError({"status": "Paid or cancelled invoices cannot be cancelled."})
        old = inv.status
        inv.status = ClientInvoice.Status.CANCELLED
        inv.save(update_fields=["status", "updated_at"])
        services.audit(request, AuditLog.Action.UPDATE, self.resource, inv, {"status": [old, "CANCELLED"]})
        return Response(self.get_serializer(inv).data)

    @action(detail=True, methods=["post"], url_path="mark-overdue")
    def mark_overdue(self, request, pk=None):
        inv = self.get_object()
        if not inv.is_overdue:
            raise ValidationError({"status": "Only issued invoices past their due date with a balance can be marked overdue."})
        inv.status = ClientInvoice.Status.OVERDUE
        inv.save(update_fields=["status", "updated_at"])
        services.audit(request, AuditLog.Action.UPDATE, self.resource, inv, {"status": "OVERDUE"})
        return Response(self.get_serializer(inv).data)

    @action(detail=True, methods=["post"])
    def payments(self, request, pk=None):
        inv = self.get_object()
        if inv.status not in {ClientInvoice.Status.ISSUED, ClientInvoice.Status.PARTIALLY_PAID, ClientInvoice.Status.OVERDUE}:
            raise ValidationError({"status": "Payments can only be recorded against issued, unpaid invoices."})
        s = StaffPaymentSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if s.validated_data["amount"] > inv.balance_due:
            raise ValidationError({"amount": f"The amount is more than the balance due ({inv.balance_due} {inv.currency})."})
        with transaction.atomic():
            pay = s.save(invoice=inv, recorded_by=request.user)
            _sync_payment_status(inv)
            services.audit(request, AuditLog.Action.CREATE, "client-payment", pay, {"invoice": inv.invoice_number, "amount": str(pay.amount), "method": pay.payment_method})
        services.notify_members(inv.organization, services.audience(inv.organization, capability="view_invoices"),
                                kind="payment_recorded", title=f"Payment recorded for invoice {inv.invoice_number}",
                                link=f"/client/invoices/{inv.pk}", dedupe=f"payment:{pay.pk}")
        inv.refresh_from_db()
        return Response(self.get_serializer(inv).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete"], url_path=r"payments/(?P<payment_id>\d+)")
    def delete_payment(self, request, pk=None, payment_id=None):
        inv = self.get_object()
        pay = get_object_or_404(ClientPayment, pk=payment_id, invoice=inv)
        reason = str(request.query_params.get("reason", "")).strip()
        if not reason:
            raise ValidationError({"reason": "Give a reason for removing a recorded payment."})
        with transaction.atomic():
            services.audit(request, AuditLog.Action.DELETE, "client-payment", pay, {"invoice": inv.invoice_number, "amount": str(pay.amount), "reason": reason[:200]})
            pay.delete()
            _sync_payment_status(inv)
        inv.refresh_from_db()
        return Response(self.get_serializer(inv).data)


# ---------------------------------------------------------------------------
# Overview, activity, options
# ---------------------------------------------------------------------------


# Audit resources of Client Management and the permission that reveals them.
ACTIVITY_RESOURCES = {
    "client-organization": "client_organizations", "client-membership": "client_users", "client-auth": "client_users",
    "client-invitation": "client_invitations", "client-project": "client_projects", "client-milestone": "client_projects",
    "client-update": "client_projects", "client-document": "client_documents", "client-ticket": "client_support",
    "client-approval": "client_approvals", "client-invoice": "client_invoices", "client-payment": "client_invoices",
}


class OverviewView(APIView):
    """Client Management summary; each figure only for staff who may view that area."""

    permission_classes = [IsClientStaff]

    def get(self, request):
        user = request.user
        services.expire_stale()
        data: dict = {}
        if has_full_view(user, "client_organizations"):
            data["organizations"] = ClientOrganization.objects.aggregate(
                active=Count("pk", filter=Q(organization_status=ClientOrganization.Status.ACTIVE)),
                pending=Count("pk", filter=Q(organization_status=ClientOrganization.Status.PENDING)),
                suspended=Count("pk", filter=Q(organization_status=ClientOrganization.Status.SUSPENDED)),
            )
            data["pending_organizations"] = StaffOrganizationSerializer(
                ClientOrganization.objects.filter(organization_status=ClientOrganization.Status.PENDING)[:6], many=True).data
        if has_full_view(user, "client_invitations"):
            data["pending_invitations"] = ClientInvitation.objects.filter(status=ClientInvitation.Status.PENDING).count()
        if can_view(user, "client_projects"):
            projects = scope_by_project(user, "client_projects", ClientProject.objects.all(), "pk")
            data["active_projects"] = projects.filter(project_status__in=["PLANNING", "NOT_STARTED", "IN_PROGRESS", "ON_HOLD", "REVIEW"]).count()
        if has_full_view(user, "client_support"):
            tickets = SupportTicket.objects.select_related("organization", "project", "created_by", "assigned_to")
            data["open_tickets"] = tickets.filter(status__in=OPEN_TICKET_STATUSES).count()
            data["waiting_for_tavqen"] = tickets.filter(status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.WAITING_FOR_TAVQEN]).count()
            data["waiting_for_client"] = tickets.filter(status=SupportTicket.Status.WAITING_FOR_CLIENT).count()
            data["recent_tickets"] = StaffTicketSerializer(tickets.filter(status__in=OPEN_TICKET_STATUSES)[:6], many=True).data
        if can_view(user, "client_approvals"):
            approvals = scope_by_project(user, "client_approvals", ClientApproval.objects.all())
            data["pending_approvals"] = approvals.filter(status=ClientApproval.Status.PENDING).count()
        if has_full_view(user, "client_invoices"):
            outstanding = ClientInvoice.objects.filter(status__in=["ISSUED", "PARTIALLY_PAID", "OVERDUE"]).prefetch_related("payments")
            by_currency: dict[str, Decimal] = {}
            for inv in outstanding:
                by_currency[inv.currency] = by_currency.get(inv.currency, Decimal("0")) + inv.balance_due
            data["outstanding_invoices"] = outstanding.count()
            data["outstanding_by_currency"] = {k: str(v) for k, v in by_currency.items()}
        return Response(data)


class ActivityView(APIView):
    """Client Management audit trail, limited to records the user may view."""

    permission_classes = [ResourcePermission]
    permission_resource = "client_activity"

    def get(self, request):
        user = request.user
        visible = Q(pk__in=[])
        for resource, perm in ACTIVITY_RESOURCES.items():
            if has_full_view(user, perm):
                visible |= Q(resource=resource)
        # Assigned-only access: entries about the assigned projects and their documents/approvals.
        assigned = assigned_projects(user)
        if not has_full_view(user, "client_projects") and has_perm(user, "client_projects.view_assigned"):
            visible |= Q(resource="client-project", object_id__in=[str(i) for i in assigned.values_list("pk", flat=True)])
        if not has_full_view(user, "client_documents") and has_perm(user, "client_documents.view_assigned"):
            ids = ClientDocument.objects.filter(project__in=assigned).values_list("pk", flat=True)
            visible |= Q(resource="client-document", object_id__in=[str(i) for i in ids])
        if not has_full_view(user, "client_approvals") and has_perm(user, "client_approvals.view_assigned"):
            ids = ClientApproval.objects.filter(project__in=assigned).values_list("pk", flat=True)
            visible |= Q(resource="client-approval", object_id__in=[str(i) for i in ids])
        qs = AuditLog.objects.filter(resource__startswith="client-").filter(visible)
        resource = request.query_params.get("resource")
        if resource:
            qs = qs.filter(resource=resource)
        if request.query_params.get("object_id"):
            qs = qs.filter(object_id=request.query_params["object_id"])
        search = request.query_params.get("search")
        if search:
            qs = qs.filter(Q(actor_email__icontains=search) | Q(object_repr__icontains=search))
        from apps.core.pagination import StandardPagination

        paginator = StandardPagination()
        page = paginator.paginate_queryset(qs.order_by("-created_at"), request, view=self)
        return paginator.get_paginated_response(AuditLogSerializer(page, many=True).data)


class OptionsView(APIView):
    """Choices and capability descriptions for staff forms."""

    permission_classes = [IsClientStaff]

    def get(self, request):
        def choices(c):
            return [{"value": v, "label": label} for v, label in c.choices]

        return Response({
            "roles": choices(ClientRole),
            "capabilities": [{"key": k, "label": v} for k, v in CAPABILITIES.items()],
            "role_defaults": {role: sorted(caps) for role, caps in ROLE_DEFAULTS.items()},
            "organization_types": choices(ClientOrganization.Type),
            "project_statuses": choices(ClientProject.Status),
            "milestone_statuses": choices(ProjectMilestone.Status),
            "document_categories": choices(ClientDocument.Category),
            "document_visibility": choices(ClientDocument.Visibility),
            "ticket_statuses": choices(SupportTicket.Status),
            "ticket_priorities": choices(SupportTicket.Priority),
            "ticket_categories": choices(SupportTicket.Category),
            "approval_types": choices(ClientApproval.Type),
            "invoice_statuses": choices(ClientInvoice.Status),
            "payment_methods": choices(ClientPayment.Method),
            "staff": [{"id": u.pk, "name": u.get_full_name() or u.email, "email": u.email} for u in staff_users_queryset()],
            "project_staff": [
                {"id": u.pk, "name": u.get_full_name() or u.email, "email": u.email, "role_label": u.get_role_display()}
                for u in User.objects.filter(is_active=True, role__in=sorted(STAFF_ROLES)).order_by("first_name", "email")
            ],
            "allowed_file_types": services.ALLOWED_EXTENSIONS,
            "max_document_mb": settings.CLIENT_DOCUMENT_MAX_BYTES // (1024 * 1024),
        })


