"""Client-facing API. Every queryset is built from the request's resolved
membership (see permissions.resolve_membership); an id that is not in that
scope simply returns 404."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import activity, services
from .pdf import pdf_response
from .models import (
    ClientApproval,
    ClientDocument,
    ClientInvitation,
    ClientInvoice,
    ClientMembership,
    ClientNotification,
    ClientProject,
    ClientRole,
    ProjectMilestone,
    ProjectUpdate,
    SupportAttachment,
    SupportMessage,
    SupportTicket,
)
from .permissions import (
    OWNER_ASSIGNABLE_ROLES,
    IsClientMember,
    approvals_for,
    capabilities,
    documents_for,
    invoices_for,
    project_overview_for,
    projects_for,
    require,
    resolve_membership,
    tickets_for,
)
from .serializers import (
    ApprovalClientSerializer,
    ClientInvitationSerializer,
    ClientMemberSerializer,
    ClientOrganizationSerializer,
    ClientProjectSerializer,
    DocumentClientSerializer,
    InvoiceClientSerializer,
    MilestoneSerializer,
    NotificationSerializer,
    SupportMessageSerializer,
    TicketClientSerializer,
    TicketCreateSerializer,
    UpdateSerializer,
)
from .throttles import ClientInviteSendThrottle

OPEN_TICKET_STATUSES = [
    SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS,
    SupportTicket.Status.WAITING_FOR_CLIENT, SupportTicket.Status.WAITING_FOR_TAVQEN,
]
UNPAID_INVOICE_STATUSES = ["ISSUED", "PARTIALLY_PAID", "OVERDUE"]
ACTIVE_PROJECT_STATUSES = [
    ClientProject.Status.PLANNING, ClientProject.Status.NOT_STARTED, ClientProject.Status.IN_PROGRESS,
    ClientProject.Status.ON_HOLD, ClientProject.Status.REVIEW,
]


def _published_updates():
    return ProjectUpdate.objects.filter(visibility=ProjectUpdate.Visibility.CLIENT).select_related("created_by")


class ClientBase:
    permission_classes = [IsClientMember]

    @property
    def membership(self) -> ClientMembership:
        return resolve_membership(self.request)


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------


class DashboardView(ClientBase, APIView):
    """Everything on the client dashboard, computed from the member's scoped data only."""

    @extend_schema(responses=OpenApiTypes.OBJECT, summary="Client dashboard (summary, action items, projects, activity)")
    def get(self, request):
        m = self.membership
        caps = capabilities(m)
        today = timezone.localdate()
        projects = list(project_overview_for(m).select_related("client_contact").prefetch_related("milestones").order_by("-updated_at"))
        active = [p for p in projects if p.project_status in ACTIVE_PROJECT_STATUSES]
        full_ids = set(projects_for(m).values_list("pk", flat=True))
        visible_docs = set(documents_for(m).values_list("pk", flat=True))
        milestones = (
            ProjectMilestone.objects.filter(project__in=project_overview_for(m))
            .exclude(status=ProjectMilestone.Status.COMPLETED)
            .select_related("project").order_by("due_date", "display_order")
        )
        upcoming = [x for x in milestones if x.due_date is not None][:5]
        updates = list(_published_updates().filter(project__in=projects_for(m)).select_related("project").prefetch_related("documents")[:5])
        latest_by_project: dict[int, ProjectUpdate] = {}
        for u in (ProjectUpdate.objects.filter(visibility=ProjectUpdate.Visibility.CLIENT, project__in=projects_for(m))
                  .order_by("-published_at").only("id", "title", "published_at", "project_id")):
            latest_by_project.setdefault(u.project_id, u)
        pending = (approvals_for(m).filter(status=ClientApproval.Status.PENDING)
                   .select_related("project", "document", "milestone", "requested_by").prefetch_related("responses__responded_by"))
        open_tickets = tickets_for(m).filter(status__in=OPEN_TICKET_STATUSES).select_related("project", "created_by")
        waiting_on_client = list(open_tickets.filter(status=SupportTicket.Status.WAITING_FOR_CLIENT)[:5])

        def project_row(p):
            row = ClientProjectSerializer(p, context={"full_access_ids": full_ids}).data
            latest = latest_by_project.get(p.pk) if p.pk in full_ids else None
            row["latest_update"] = {"id": latest.pk, "title": latest.title, "published_at": latest.published_at} if latest else None
            return row

        actions: list[dict] = []
        if "respond_approvals" in caps:
            for a in pending[:10]:
                actions.append({"kind": "approval", "id": a.pk, "title": a.title, "detail": a.project.project_name, "due_date": a.due_date,
                                "overdue": bool(a.due_date and a.due_date < today), "link": f"/client/approvals?focus={a.pk}"})
        for t in waiting_on_client:
            actions.append({"kind": "support_reply", "id": t.pk, "title": t.subject, "detail": f"{t.ticket_number} · Tavqen is waiting for your reply",
                            "due_date": None, "overdue": False, "link": f"/client/support/{t.pk}"})
        for p in active:
            if p.pk in full_ids and p.project_status == ClientProject.Status.REVIEW:
                actions.append({"kind": "project_review", "id": p.pk, "title": p.project_name, "detail": "Waiting for your review",
                                "due_date": None, "overdue": False, "link": f"/client/projects/{p.pk}"})

        summary = {
            "active_projects": len(active),
            "completed_projects": sum(1 for p in projects if p.project_status == ClientProject.Status.COMPLETED),
            "pending_approvals": pending.count(),
            "open_tickets": open_tickets.count(),
            "documents": len(visible_docs),
        }
        data = {
            "summary": summary,
            "action_required": actions,
            "projects": {
                "active": [project_row(p) for p in active],
                "total": len(projects),
                # Kept for older consumers of this endpoint.
                "attention": [
                    {"id": p.pk, "project_name": p.project_name, "reason": "On hold" if p.project_status == ClientProject.Status.ON_HOLD else "Waiting for your review"}
                    for p in active if p.pk in full_ids and p.project_status in {ClientProject.Status.ON_HOLD, ClientProject.Status.REVIEW}
                ],
            },
            "upcoming_milestones": [
                {"id": x.pk, "title": x.title, "due_date": x.due_date, "status": x.status, "status_label": x.get_status_display(),
                 "overdue": x.due_date < today, "project": {"id": x.project_id, "project_name": x.project.project_name}}
                for x in upcoming
            ],
            "recent_updates": [
                {**UpdateSerializer(u, context={"visible_document_ids": visible_docs}).data, "project": {"id": u.project_id, "project_name": u.project.project_name}}
                for u in updates
            ],
            "pending_approvals": ApprovalClientSerializer(pending[:5], many=True, context={"membership": m, "visible_document_ids": visible_docs}).data,
            "pending_approvals_count": summary["pending_approvals"],
            "open_tickets": TicketClientSerializer(open_tickets[:5], many=True).data,
            "open_tickets_count": summary["open_tickets"],
            "recent_documents": DocumentClientSerializer(documents_for(m).select_related("project", "uploaded_by")[:5], many=True).data,
            "notifications": NotificationSerializer(
                ClientNotification.objects.filter(user=request.user, organization=m.organization)[:5], many=True
            ).data,
            "activity": activity.feed(m, limit=8),
        }
        if "view_invoices" in caps:
            unpaid = list(invoices_for(m).filter(status__in=UNPAID_INVOICE_STATUSES).select_related("project").prefetch_related("payments"))
            outstanding: dict[str, Decimal] = {}
            for inv in unpaid:
                outstanding[inv.currency] = outstanding.get(inv.currency, Decimal("0")) + inv.balance_due
                soon = bool(inv.due_date and today <= inv.due_date <= today + timedelta(days=settings.CLIENT_INVOICE_REMINDER_DAYS))
                if inv.is_overdue or soon:
                    actions.append({
                        "kind": "invoice", "id": inv.pk, "title": f"Invoice {inv.invoice_number}",
                        "detail": f"{inv.currency} {inv.balance_due:,.2f} " + ("overdue" if inv.is_overdue else "due soon"),
                        "due_date": inv.due_date, "overdue": inv.is_overdue, "link": f"/client/invoices/{inv.pk}",
                    })
            data["unpaid_invoices"] = InvoiceClientSerializer(unpaid[:5], many=True, context={"visible_document_ids": visible_docs}).data
            data["unpaid_invoices_count"] = len(unpaid)
            summary["unpaid_invoices"] = len(unpaid)
            summary["outstanding_by_currency"] = {k: str(v.quantize(Decimal("0.01"))) for k, v in outstanding.items()}
        actions.sort(key=lambda x: (not x["overdue"], x["due_date"] is None, str(x["due_date"] or "")))
        return Response(data)


class ActivityView(ClientBase, APIView):
    """Recent business events the member is allowed to see (optionally for one project)."""

    @extend_schema(responses=OpenApiTypes.OBJECT, summary="Client activity feed (?project=<id>&limit=<1-100>)")
    def get(self, request):
        m = self.membership
        raw = request.query_params.get("project")
        pid = None
        if raw:
            if not str(raw).isdigit() or not project_overview_for(m).filter(pk=int(raw)).exists():
                raise NotFound()
            pid = int(raw)
        try:
            limit = max(1, min(int(request.query_params.get("limit", 50)), 100))
        except ValueError:
            limit = 50
        return Response({"results": activity.feed(m, limit=limit, project_id=pid)})


# ---------------------------------------------------------------------------
# Organization & members
# ---------------------------------------------------------------------------


class OrganizationView(ClientBase, APIView):
    @extend_schema(responses=ClientOrganizationSerializer)
    def get(self, request):
        m = self.membership
        return Response(ClientOrganizationSerializer(m.organization).data)


class OrganizationChangeRequestView(ClientBase, APIView):
    """Clients cannot edit organization records directly; they ask Tavqen via a ticket."""

    def post(self, request):
        m = self.membership
        require(m, "submit_tickets", "Your role cannot send requests to Tavqen. Ask your organization owner.")
        message = str(request.data.get("message", "")).strip()
        if len(message) < 10:
            raise ValidationError({"message": "Describe the change you need (at least a sentence)."})
        ticket = SupportTicket.objects.create(
            organization=m.organization, subject="Organization details change request", description=message[:10_000],
            category=SupportTicket.Category.GENERAL, created_by=request.user, status=SupportTicket.Status.WAITING_FOR_TAVQEN,
        )
        SupportMessage.objects.create(ticket=ticket, sender=request.user, message=message[:10_000])
        services.audit(request, "create", "client-ticket", ticket, {"event": "organization_change_request"})
        services.notify_staff(f"Client change request {ticket.ticket_number}", f"{m.organization.organization_name} requested a change to its details.")
        return Response(TicketClientSerializer(ticket).data, status=status.HTTP_201_CREATED)


class MemberViewSet(ClientBase, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = ClientMemberSerializer
    pagination_class = None

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # API schema generation (no client session)
            return ClientMembership.objects.none()
        m = self.membership
        qs = ClientMembership.objects.filter(organization=m.organization).select_related("user")
        if "manage_members" not in capabilities(m):
            qs = qs.filter(status=ClientMembership.Status.ACTIVE)
        return qs.order_by("role", "user__first_name")

    def _managed_target(self, pk) -> ClientMembership:
        m = self.membership
        require(m, "manage_members", "Only organization owners can manage members.")
        target = get_object_or_404(ClientMembership, pk=pk, organization=m.organization)
        if target.pk == m.pk:
            raise PermissionDenied("You cannot change your own membership.")
        if target.role == ClientRole.OWNER:
            raise PermissionDenied("Organization owners can only be changed by Tavqen.")
        return target

    @action(detail=True, methods=["post"])
    def role(self, request, pk=None):
        target = self._managed_target(pk)
        role = request.data.get("role")
        if role not in OWNER_ASSIGNABLE_ROLES:
            raise ValidationError({"role": "Choose project manager, member or finance contact."})
        old = target.role
        target.role = role
        target.save(update_fields=["role", "updated_at"])
        services.audit(request, "update", "client-membership", target, {"role": [old, role], "by_client": True})
        return Response(ClientMemberSerializer(target, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def remove(self, request, pk=None):
        target = self._managed_target(pk)
        target.status = ClientMembership.Status.REVOKED
        target.save(update_fields=["status", "updated_at"])
        services.audit(request, "update", "client-membership", target, {"status": "REVOKED", "by_client": True})
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrgInvitationViewSet(ClientBase, mixins.ListModelMixin, viewsets.GenericViewSet):
    """Owners inviting colleagues. Only non-owner client roles can be granted."""

    serializer_class = ClientInvitationSerializer
    pagination_class = None

    def get_throttles(self):
        if self.action in {"create", "resend"}:
            return [ClientInviteSendThrottle()]
        return super().get_throttles()

    def _check(self):
        m = self.membership
        require(m, "invite_members", "Only organization owners can invite people.")
        if not m.organization.allow_owner_invitations:
            raise PermissionDenied("Invitations for this organization are handled by Tavqen. Please contact your account manager.")
        return m

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # API schema generation (no client session)
            return ClientInvitation.objects.none()
        m = self._check()
        services.expire_stale(m.organization)
        return ClientInvitation.objects.filter(organization=m.organization).order_by("-created_at")[:50]

    def create(self, request):
        m = self._check()
        role = request.data.get("invited_role")
        if role not in OWNER_ASSIGNABLE_ROLES:
            raise ValidationError({"invited_role": "Choose project manager, member or finance contact."})
        inv, delivery = services.create_invitation(
            request=request, organization=m.organization, email=str(request.data.get("email", "")), role=role, by_client=True
        )
        # Clients never receive raw links: if email is unavailable Tavqen staff resend it.
        return Response({**ClientInvitationSerializer(inv).data, "emailed": delivery["emailed"]}, status=status.HTTP_201_CREATED)

    def _own(self, pk) -> ClientInvitation:
        m = self._check()
        inv = get_object_or_404(ClientInvitation, pk=pk, organization=m.organization)
        if inv.invited_role == ClientRole.OWNER:
            raise PermissionDenied("This invitation is managed by Tavqen.")
        return inv

    @action(detail=True, methods=["post"])
    def resend(self, request, pk=None):
        delivery = services.resend_invitation(request=request, invitation=self._own(pk))
        return Response({"emailed": delivery["emailed"]})

    @action(detail=True, methods=["post"])
    def revoke(self, request, pk=None):
        services.revoke_invitation(request=request, invitation=self._own(pk))
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------


class ProjectViewSet(ClientBase, viewsets.ReadOnlyModelViewSet):
    serializer_class = ClientProjectSerializer
    search_fields = ["project_name", "project_code"]
    filterset_fields = ["project_status"]

    """Read-only for every client role. Two levels:
    full     - projects_for(): updates, project documents, approvals, tickets
    overview - project_overview_for() only (finance contacts by default): basic
               information, milestone timeline, the project's invoices and
               financial documents. Nothing here can modify a project."""

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # API schema generation (no client session)
            return ClientProject.objects.none()
        return project_overview_for(self.membership).select_related("client_contact").prefetch_related("milestones").order_by("-updated_at")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["full_access_ids"] = set(projects_for(self.membership).values_list("pk", flat=True))
        return ctx

    def retrieve(self, request, *args, **kwargs):
        m = self.membership
        project = self.get_object()  # 404 unless in the member's overview scope
        full = projects_for(m).filter(pk=project.pk).exists()
        docs = documents_for(m).filter(project=project).select_related("project")
        visible_docs = set(documents_for(m).values_list("pk", flat=True))
        data = {
            **ClientProjectSerializer(project, context=self.get_serializer_context()).data,
            "milestones": MilestoneSerializer(project.milestones.all(), many=True).data,
            # documents_for() already limits overview members to financial documents.
            "documents": DocumentClientSerializer(docs[:20], many=True).data,
            "updates": [],
            "approvals": [],
            "open_tickets": [],
        }
        data["activity"] = activity.feed(m, limit=15, project_id=project.pk)
        if full:
            data["updates"] = UpdateSerializer(
                _published_updates().filter(project=project).prefetch_related("documents")[:20], many=True,
                context={"visible_document_ids": visible_docs},
            ).data
            data["approvals"] = ApprovalClientSerializer(
                approvals_for(m).filter(project=project).select_related("project", "document", "milestone", "requested_by")
                .prefetch_related("responses__responded_by")[:20],
                many=True, context={"membership": m, "visible_document_ids": visible_docs},
            ).data
            data["open_tickets"] = TicketClientSerializer(tickets_for(m).filter(project=project, status__in=OPEN_TICKET_STATUSES), many=True).data
        if "view_invoices" in capabilities(m):
            data["invoices"] = InvoiceClientSerializer(
                invoices_for(m).filter(project=project).prefetch_related("payments"), many=True,
                context={"visible_document_ids": visible_docs},
            ).data
        return Response(data)

    @action(detail=True, methods=["get"])
    def milestones(self, request, pk=None):
        return Response(MilestoneSerializer(self.get_object().milestones.all(), many=True).data)

    @action(detail=True, methods=["get"])
    def updates(self, request, pk=None):
        project = self.get_object()
        if not projects_for(self.membership).filter(pk=project.pk).exists():
            raise PermissionDenied("Project updates are shared with the project's members.")
        page = self.paginate_queryset(_published_updates().filter(project=project).prefetch_related("documents"))
        visible = set(documents_for(self.membership).values_list("pk", flat=True))
        return self.get_paginated_response(UpdateSerializer(page, many=True, context={"visible_document_ids": visible}).data)


# ---------------------------------------------------------------------------
# Support
# ---------------------------------------------------------------------------


def _save_attachments(request, message: SupportMessage) -> list[SupportAttachment]:
    files = request.FILES.getlist("attachments")
    if len(files) > 5:
        raise ValidationError({"attachments": "Attach at most 5 files per message."})
    out = []
    for f in files:
        try:
            name, ctype = services.validate_upload(f, settings.CLIENT_ATTACHMENT_MAX_BYTES)
        except ValidationError as exc:
            raise ValidationError({"attachments": exc.detail}) from exc
        out.append(SupportAttachment.objects.create(
            message=message, ticket=message.ticket, file=f, original_filename=name, content_type=ctype, size_bytes=f.size
        ))
    return out


class TicketViewSet(ClientBase, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = TicketClientSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    filterset_fields = ["status", "category", "project"]
    search_fields = ["subject", "ticket_number"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # API schema generation (no client session)
            return SupportTicket.objects.none()
        return tickets_for(self.membership).select_related("project", "created_by").order_by("-last_activity_at")

    def create(self, request):
        m = self.membership
        require(m, "submit_tickets", "Your role cannot open support requests. Ask your organization owner.")
        s = TicketCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = s.validated_data
        project = None
        if data.get("project"):
            project = project_overview_for(m).filter(pk=data["project"]).first()
            if project is None:
                raise ValidationError({"project": "Choose one of your projects."})
        with transaction.atomic():
            ticket = SupportTicket.objects.create(
                organization=m.organization, project=project, subject=data["subject"].strip(), description=data["description"].strip(),
                category=data["category"], priority=data["priority"], created_by=request.user,
            )
            msg = SupportMessage.objects.create(ticket=ticket, sender=request.user, message=ticket.description)
            _save_attachments(request, msg)
        services.audit(request, "create", "client-ticket", ticket, {"category": ticket.category, "priority": ticket.priority})
        services.notify_staff(f"New client support ticket {ticket.ticket_number}", f"{m.organization.organization_name} opened “{ticket.subject}” ({ticket.get_priority_display()}).")
        return Response(TicketClientSerializer(ticket).data, status=status.HTTP_201_CREATED)

    def retrieve(self, request, *args, **kwargs):
        ticket = self.get_object()
        messages = ticket.messages.filter(is_internal=False).select_related("sender").prefetch_related("attachments")
        return Response({**TicketClientSerializer(ticket).data, "messages": SupportMessageSerializer(messages, many=True).data})

    @action(detail=True, methods=["post"])
    def reply(self, request, pk=None):
        m = self.membership
        require(m, "submit_tickets", "Your role cannot reply to support requests.")
        ticket = self.get_object()
        if ticket.status == SupportTicket.Status.CLOSED:
            raise ValidationError({"message": "This request is closed. Open a new one if you need more help."})
        text = str(request.data.get("message", "")).strip()
        if not text:
            raise ValidationError({"message": "Write a message."})
        with transaction.atomic():
            msg = SupportMessage.objects.create(ticket=ticket, sender=request.user, message=text[:10_000])
            _save_attachments(request, msg)
            services.apply_ticket_status(ticket, SupportTicket.Status.WAITING_FOR_TAVQEN)
            ticket.last_activity_at = timezone.now()
            ticket.save(update_fields=["status", "last_activity_at", "closed_at", "updated_at"])
        services.audit(request, "update", "client-ticket", ticket, {"event": "client_reply"})
        services.notify_staff(f"Client reply on {ticket.ticket_number}", f"{m.organization.organization_name} replied to “{ticket.subject}”.")
        return Response(SupportMessageSerializer(msg).data, status=status.HTTP_201_CREATED)

    def _check_owner(self, ticket, verb: str):
        if ticket.created_by_id != self.request.user.pk and "view_all_tickets" not in capabilities(self.membership):
            raise PermissionDenied(f"Only the person who opened this request can {verb} it.")

    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        ticket = self.get_object()
        self._check_owner(ticket, "close")
        if ticket.status == SupportTicket.Status.CLOSED:
            raise ValidationError({"status": "This request is already closed."})
        old = ticket.status
        services.apply_ticket_status(ticket, SupportTicket.Status.CLOSED)
        ticket.last_activity_at = timezone.now()
        ticket.save(update_fields=["status", "closed_at", "last_activity_at", "updated_at"])
        services.audit(request, "update", "client-ticket", ticket, {"status": [old, "CLOSED"], "by_client": True})
        return Response(TicketClientSerializer(ticket).data)

    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        m = self.membership
        require(m, "submit_tickets", "Your role cannot reopen support requests.")
        ticket = self.get_object()
        self._check_owner(ticket, "reopen")
        if not services.client_can_reopen(ticket):
            raise ValidationError({"status": f"Only resolved or closed requests from the last {settings.CLIENT_TICKET_REOPEN_DAYS} days can be reopened. Please open a new request."})
        text = str(request.data.get("message", "")).strip()
        if len(text) < 5:
            raise ValidationError({"message": "Tell us why you are reopening this request."})
        old = ticket.status
        with transaction.atomic():
            SupportMessage.objects.create(ticket=ticket, sender=request.user, message=text[:10_000])
            services.apply_ticket_status(ticket, SupportTicket.Status.WAITING_FOR_TAVQEN)
            ticket.last_activity_at = timezone.now()
            ticket.save(update_fields=["status", "closed_at", "last_activity_at", "updated_at"])
        services.audit(request, "update", "client-ticket", ticket, {"status": [old, ticket.status], "event": "reopened", "by_client": True})
        services.notify_staff(f"Client reopened {ticket.ticket_number}", f"{m.organization.organization_name} reopened “{ticket.subject}”.")
        return Response(TicketClientSerializer(ticket).data)


class AttachmentDownloadView(ClientBase, APIView):
    def get(self, request, pk: int):
        att = get_object_or_404(
            SupportAttachment.objects.select_related("message"),
            pk=pk, ticket__in=tickets_for(self.membership), message__is_internal=False,
        )
        return services.file_response(att.file, att.original_filename, att.content_type)


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------


class DocumentViewSet(ClientBase, viewsets.ReadOnlyModelViewSet):
    serializer_class = DocumentClientSerializer
    filterset_fields = ["category", "project"]
    search_fields = ["title", "original_filename"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # API schema generation (no client session)
            return ClientDocument.objects.none()
        return documents_for(self.membership).select_related("project").order_by("-uploaded_at")

    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        doc = self.get_object()  # 404 unless this member may see it
        services.audit(request, "update", "client-document", doc, {"event": "downloaded"})
        return services.file_response(doc.file, doc.original_filename, doc.content_type)


# ---------------------------------------------------------------------------
# Approvals
# ---------------------------------------------------------------------------


class ApprovalViewSet(ClientBase, viewsets.ReadOnlyModelViewSet):
    serializer_class = ApprovalClientSerializer
    filterset_fields = ["status", "project", "approval_type"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # API schema generation (no client session)
            return ClientApproval.objects.none()
        return approvals_for(self.membership).select_related("project", "document", "milestone", "responded_by", "requested_by").prefetch_related(
            "responses__responded_by").exclude(
            status=ClientApproval.Status.CANCELLED
        )

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        m = self.membership
        ctx.update(membership=m, visible_document_ids=set(documents_for(m).values_list("pk", flat=True)))
        return ctx

    @action(detail=True, methods=["post"])
    def respond(self, request, pk=None):
        m = self.membership
        require(m, "respond_approvals", "Your role cannot respond to approval requests.")
        decision = request.data.get("decision")
        comment = str(request.data.get("comment", "")).strip()[:5000]
        if decision not in {"approve", "reject"}:
            raise ValidationError({"decision": "Choose approve or request changes."})
        if decision == "reject" and not comment:
            raise ValidationError({"comment": "Tell us what needs to change."})
        approval = self.get_object()
        # One decision per round (conditional update); every decision is kept in the history.
        services.record_approval_response(request=request, approval=approval, decision=decision, comment=comment)
        services.notify_staff(f"Client approval {approval.get_status_display().lower()}", f"{m.organization.organization_name}: “{approval.title}” - {approval.get_status_display()}.")
        services.notify_members(
            m.organization, services.audience(m.organization, project=approval.project, capability="respond_approvals", exclude_user=request.user),
            kind="approval_decision", title=f"Decision recorded: {approval.title}", link="/client/approvals",
            dedupe=f"approval_decision:{approval.pk}:{approval.round}",
        )
        return Response(self.get_serializer(approval).data)


# ---------------------------------------------------------------------------
# Invoices
# ---------------------------------------------------------------------------


class InvoiceViewSet(ClientBase, viewsets.ReadOnlyModelViewSet):
    serializer_class = InvoiceClientSerializer
    filterset_fields = ["status", "project"]
    search_fields = ["invoice_number"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # API schema generation (no client session)
            return ClientInvoice.objects.none()
        return invoices_for(self.membership).select_related("project").prefetch_related("payments")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["visible_document_ids"] = set(documents_for(self.membership).values_list("pk", flat=True))
        return ctx

    @action(detail=True, methods=["get"])
    def pdf(self, request, pk=None):
        invoice = self.get_object()  # 404 unless an issued invoice of this organization and the member may see invoices
        services.audit(request, "update", "client-invoice", invoice, {"event": "pdf_downloaded", "by_client": True})
        return pdf_response(invoice)


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------


class NotificationViewSet(ClientBase, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = NotificationSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # API schema generation (no client session)
            return ClientNotification.objects.none()
        qs = ClientNotification.objects.filter(user=self.request.user, organization=self.membership.organization)
        if self.request.query_params.get("unread") in {"1", "true"}:
            qs = qs.filter(read_at__isnull=True)
        return qs

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        self.get_queryset().filter(pk=pk, read_at__isnull=True).update(read_at=timezone.now())
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        n = self.get_queryset().filter(read_at__isnull=True).update(read_at=timezone.now())
        return Response({"marked": n})


