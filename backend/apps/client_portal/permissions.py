"""
Client Portal authorization.

Every client request resolves a *current membership* on the server:
  authenticated user + role CLIENT + active account
  + ACTIVE membership in an ACTIVE organization (the one chosen in the session).
All client querysets are then filtered through that membership, so changing
an id in a URL can only ever reach records of the user's own organization
that their capabilities allow. Nothing relies on the frontend hiding things.

Capabilities come from the member's role and can be overridden per member by
staff (ClientMembership.permission_overrides).
"""

from __future__ import annotations

from django.db.models import Q, QuerySet
from rest_framework.exceptions import NotAuthenticated, PermissionDenied
from rest_framework.permissions import BasePermission

from apps.accounts.models import Role
from apps.core.access import can_view, has_full_view, has_perm, is_staff_user
from apps.core.permissions import role_of

from .models import (
    ClientApproval,
    ClientDocument,
    ClientInvoice,
    ClientMembership,
    ClientOrganization,
    ClientProject,
    ClientRole,
    SupportTicket,
)

SESSION_ORG_KEY = "client_portal_org_id"

CAPABILITIES = {
    "view_all_projects": "See every client-visible project of the organization (otherwise only assigned projects)",
    # Read-only overview: project names, codes, status, dates and milestone timeline.
    # It does NOT open project updates, project documents, approvals or tickets, which
    # still require full access (view_all_projects or being added to the project).
    "view_project_list": "See all of the organization's projects as a read-only overview",
    "view_documents": "View and download shared documents",
    "view_invoices": "View invoices and payment records",
    "view_all_tickets": "See all support tickets of the organization (otherwise only their own)",
    "submit_tickets": "Open and reply to support tickets",
    "respond_approvals": "Approve or request changes on deliverables",
    "invite_members": "Invite colleagues (never owners or Tavqen staff)",
    "manage_members": "Change roles of and remove non-owner members",
}

ROLE_DEFAULTS: dict[str, set[str]] = {
    ClientRole.OWNER: set(CAPABILITIES),
    ClientRole.PROJECT_MANAGER: {"view_documents", "view_all_tickets", "submit_tickets", "respond_approvals"},
    ClientRole.MEMBER: {"view_documents", "submit_tickets"},
    ClientRole.FINANCE: {"view_invoices", "view_documents", "submit_tickets", "view_project_list"},
}
# Roles an organization owner may hand out. Owners are created by Tavqen staff only.
OWNER_ASSIGNABLE_ROLES = {ClientRole.PROJECT_MANAGER, ClientRole.MEMBER, ClientRole.FINANCE}


def capabilities(membership: ClientMembership) -> set[str]:
    caps = set(ROLE_DEFAULTS.get(membership.role, set()))
    for key, allowed in (membership.permission_overrides or {}).items():
        if key in CAPABILITIES:
            (caps.add if allowed else caps.discard)(key)
    return caps


def is_client_user(user) -> bool:
    return bool(user and user.is_authenticated and user.is_active and role_of(user) == Role.CLIENT)


def active_memberships(user) -> QuerySet[ClientMembership]:
    return ClientMembership.objects.select_related("organization").filter(
        user=user,
        status=ClientMembership.Status.ACTIVE,
        organization__organization_status=ClientOrganization.Status.ACTIVE,
    )


def resolve_membership(request) -> ClientMembership:
    """The membership the request acts as. Raises if there is none."""
    user = request.user
    if not user or not user.is_authenticated:
        raise NotAuthenticated("Please sign in to the client portal.")
    if not is_client_user(user):
        raise PermissionDenied("This area is for Tavqen client accounts.")
    cached = getattr(request, "_client_membership", None)
    if cached is not None:
        return cached
    memberships = active_memberships(user)
    wanted = request.session.get(SESSION_ORG_KEY) if hasattr(request, "session") else None
    membership = memberships.filter(organization_id=wanted).first() if wanted else None
    membership = membership or memberships.order_by("joined_at").first()
    if membership is None:
        raise PermissionDenied("Your client portal access is not active. Please contact Tavqen.")
    if hasattr(request, "session") and request.session.get(SESSION_ORG_KEY) != membership.organization_id:
        request.session[SESSION_ORG_KEY] = membership.organization_id
    request._client_membership = membership
    return membership


class IsClientMember(BasePermission):
    message = "Client portal access required."

    def has_permission(self, request, view):
        resolve_membership(request)
        return True


def require(membership: ClientMembership, capability: str, message: str = "") -> None:
    if capability not in capabilities(membership):
        raise PermissionDenied(message or "Your role does not include access to this area.")


# ---- Scoped querysets ------------------------------------------------------


def projects_for(m: ClientMembership) -> QuerySet[ClientProject]:
    """Projects with FULL access: updates, project documents, approvals, tickets."""
    qs = ClientProject.objects.filter(organization=m.organization, visibility=ClientProject.Visibility.CLIENT)
    if "view_all_projects" not in capabilities(m):
        qs = qs.filter(members__membership=m)
    return qs.distinct()


def project_overview_for(m: ClientMembership) -> QuerySet[ClientProject]:
    """Projects the member may *see* in lists and the read-only overview: full-access
    projects, plus every client-visible project of the organization for members with
    view_project_list (finance contacts by default). Never other organizations, never
    internal projects."""
    caps = capabilities(m)
    if "view_all_projects" in caps or "view_project_list" in caps:
        return ClientProject.objects.filter(organization=m.organization, visibility=ClientProject.Visibility.CLIENT)
    return projects_for(m)


def documents_for(m: ClientMembership) -> QuerySet[ClientDocument]:
    caps = capabilities(m)
    base = ClientDocument.objects.filter(organization=m.organization, is_current=True).exclude(
        visibility=ClientDocument.Visibility.STAFF
    )
    full = projects_for(m)
    # Organization-wide documents, or documents on a project the member fully accesses.
    in_scope = Q(project__isnull=True) | Q(project__in=full)
    rules = Q(pk__in=[])
    if "view_documents" in caps:
        rules |= Q(visibility=ClientDocument.Visibility.ORGANIZATION) & in_scope
        rules |= Q(visibility=ClientDocument.Visibility.PROJECT, project__in=full)
    if "view_invoices" in caps or m.role == ClientRole.OWNER:
        # Financial documents belong to the organization's finance contacts even when
        # they are attached to a project the person is not a member of.
        finance_scope = Q(project__isnull=True) | Q(project__in=project_overview_for(m))
        rules |= Q(visibility=ClientDocument.Visibility.FINANCE) & finance_scope
    if m.role == ClientRole.OWNER:
        rules |= Q(visibility=ClientDocument.Visibility.OWNERS) & in_scope
    return base.filter(rules).distinct()


def tickets_for(m: ClientMembership) -> QuerySet[SupportTicket]:
    caps = capabilities(m)
    qs = SupportTicket.objects.filter(organization=m.organization)
    rule = Q(created_by=m.user)
    if "view_all_tickets" in caps:
        rule |= Q(project__isnull=True) | Q(project__in=projects_for(m))
    if "view_invoices" in caps:
        rule |= Q(category=SupportTicket.Category.BILLING)
    return qs.filter(rule).distinct()


def approvals_for(m: ClientMembership) -> QuerySet[ClientApproval]:
    return ClientApproval.objects.filter(organization=m.organization, project__in=projects_for(m))


def invoices_for(m: ClientMembership) -> QuerySet[ClientInvoice]:
    require(m, "view_invoices", "Invoices are available to organization owners and finance contacts.")
    return ClientInvoice.objects.filter(organization=m.organization).exclude(status=ClientInvoice.Status.DRAFT)


# ---- Staff ----------------------------------------------------------------


# Staff access to Client Management is decided per resource by apps.core.access
# (client_organizations.*, client_projects.*, client_invoices.*, ...). Staff who hold only
# ``<resource>.view_assigned`` see records of client projects they are assigned to
# (ClientProject.assigned_staff); every other record is outside their queryset (404).

CLIENT_RESOURCES = ("client_organizations", "client_users", "client_invitations", "client_projects", "client_support",
                    "client_documents", "client_approvals", "client_invoices", "client_activity")


def is_client_staff(user) -> bool:
    """Staff with access to at least one Client Management area."""
    return is_staff_user(user) and any(can_view(user, r) for r in CLIENT_RESOURCES)


class IsClientStaff(BasePermission):
    """Any Client Management access (overview, form options). Data is filtered per permission."""

    message = "You do not have access to Client Management."

    def has_permission(self, request, view):
        return is_client_staff(request.user)


def assigned_projects(user) -> QuerySet[ClientProject]:
    return ClientProject.objects.filter(assigned_staff=user)


def scope_by_project(user, resource: str, qs: QuerySet, project_field: str = "project") -> QuerySet:
    """Narrow ``qs`` to the user's assigned client projects unless they have full view of ``resource``."""
    if has_full_view(user, resource):
        return qs
    if has_perm(user, f"{resource}.view_assigned"):
        if project_field == "pk":
            return qs.filter(assigned_staff=user).distinct()
        return qs.filter(**{f"{project_field}__in": assigned_projects(user)})
    return qs.none()
