"""Team-based staff permissions: the single source of truth for who may do what.

A permission is ``"<resource>.<action>"`` (e.g. ``"leads.edit"``). Resources follow the
real admin features and are grouped by the sidebar category they appear under, but the
category is presentation only: access is decided per permission.

Effective permissions of a staff user =
    the defaults of their role  (ROLE_DEFAULTS)
  + permissions granted to them individually  (User.extra_permissions, GRANTABLE only)

SUPER_ADMIN and ADMIN hold every permission. CLIENT accounts (Client Portal) hold none:
they are authorised separately by organization membership (apps.client_portal.permissions).

Server-side enforcement goes through ``ResourcePermission`` (DRF) or ``has_perm``; the
frontend only mirrors the list returned by /auth/me/ to hide what would be refused.
"""

from __future__ import annotations

from dataclasses import dataclass

from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.accounts.models import Role

# --------------------------------------------------------------------------
# Roles
# --------------------------------------------------------------------------

FULL_ACCESS_ROLES = frozenset({Role.SUPER_ADMIN, Role.ADMIN})
TEAM_ROLES = frozenset({Role.SEO_TEAM, Role.SALES_TEAM, Role.CONTENT_TEAM, Role.SUPPORT_TEAM})
# Every internal (Tavqen) account. EDITOR is the original content role, kept unchanged.
STAFF_ROLES = FULL_ACCESS_ROLES | TEAM_ROLES | {Role.EDITOR}


def role_of(user) -> str | None:
    if not user or not user.is_authenticated or not user.is_active:
        return None
    if user.is_superuser:
        return Role.SUPER_ADMIN
    return user.role


def is_staff_user(user) -> bool:
    """Any active internal account (never a Client Portal user)."""
    return role_of(user) in STAFF_ROLES


# --------------------------------------------------------------------------
# Catalogue
# --------------------------------------------------------------------------

ACTION_LABELS = {
    "view": "View",
    "view_assigned": "View assigned only",
    "create": "Create",
    "edit": "Edit",
    "delete": "Delete",
    "publish": "Publish",
    "approve": "Approve",
    "send": "Send",
    "export": "Export",
    "manage_settings": "Manage settings",
    "manage": "Manage",
}

CATEGORIES = [
    ("website", "Website content"),
    ("products", "Products"),
    ("portfolio", "Portfolio"),
    ("inbox", "Inbox & careers"),
    ("sales", "Sales"),
    ("clients", "Client Portal"),
    ("seo", "SEO"),
    ("system", "System"),
]

CRUD = ("view", "create", "edit", "delete")
CONTENT = (*CRUD, "publish")


@dataclass(frozen=True)
class Resource:
    label: str
    category: str
    actions: tuple[str, ...]
    help: str = ""


RESOURCES: dict[str, Resource] = {
    # Website content
    "pages": Resource("Pages & sections", "website", CONTENT, "Create/delete apply to page records; sections are edited with Edit."),
    "services": Resource("Services", "website", CONTENT),
    "team": Resource("Team", "website", CONTENT),
    "faqs": Resource("FAQs", "website", CONTENT),
    "legal": Resource("Legal pages", "website", CONTENT),
    "navigation": Resource("Navigation & footer", "website", CRUD),
    "media": Resource("Media library", "website", CRUD),
    # Products
    "products": Resource("Products & product updates", "products", CONTENT),
    "product_categories": Resource("Product categories", "products", CRUD),
    # Portfolio
    "projects": Resource("Projects & case studies", "portfolio", CONTENT),
    "project_categories": Resource("Project categories", "portfolio", CRUD),
    # Inbox & careers
    "inquiries": Resource("Inquiries", "inbox", ("view", "edit", "delete"), "Confidential contact details."),
    "careers": Resource("Job openings", "inbox", CONTENT),
    "applications": Resource("Job applications", "inbox", ("view", "edit", "delete"), "Confidential CVs and contact details."),
    # Sales
    "leads": Resource("Leads & follow-ups", "sales", ("view", "create", "edit"), "Includes the sales overview, activities and assignment."),
    "proposals": Resource("Proposals", "sales", ("view", "create", "edit", "delete", "approve", "send"),
                          "Approve = internal sign-off before sending; Send = issue client links."),
    "proposal_templates": Resource("Proposal templates", "sales", CRUD),
    "proposal_settings": Resource("Proposal settings & taxes", "sales", ("manage_settings",), "Reading taxes and defaults comes with Proposals › View."),
    # Client Portal
    "client_organizations": Resource("Organizations", "clients", ("view", "create", "edit", "approve"), "Approve covers approve, suspend, reactivate and archive."),
    "client_users": Resource("Client users", "clients", ("view", "edit")),
    "client_invitations": Resource("Invitations", "clients", ("view", "send")),
    "client_projects": Resource("Client projects", "clients", ("view", "view_assigned", "create", "edit", "delete"),
                                "Includes milestones and project updates. “View assigned only” limits to projects the user is assigned to."),
    "client_support": Resource("Support tickets", "clients", ("view", "edit")),
    "client_documents": Resource("Client documents", "clients", ("view", "view_assigned", "create", "edit", "delete")),
    "client_approvals": Resource("Approvals", "clients", ("view", "view_assigned", "create", "edit")),
    "client_invoices": Resource("Invoices & payments", "clients", ("view", "create", "edit", "delete", "send"), "Financial records. Send = issue an invoice."),
    "client_activity": Resource("Client activity", "clients", ("view",), "Only shows activity for client records the user can see."),
    # SEO
    "seo": Resource("SEO workspace", "seo", ("view", "edit", "publish", "export", "manage_settings"),
                    "Edit = page metadata and alt text (for review). Publish = approve/publish, technical fields, audits, redirects, bulk import. "
                    "Manage settings = global SEO settings, robots.txt, sitemap and integrations."),
    # System
    "site_settings": Resource("Site settings", "system", ("view", "manage_settings")),
    "audit_log": Resource("Audit log", "system", ("view",)),
    "email_log": Resource("Email delivery log", "system", ("view", "manage_settings"),
                          "Recipients, subjects and delivery status of emails the system sent. Manage settings = edit the suppression list."),
    "users": Resource("Staff & permissions", "system", ("manage",), "Administrators only; cannot be granted."),
}

ALL_PERMISSIONS = frozenset(f"{r}.{a}" for r, res in RESOURCES.items() for a in res.actions)
# Account and permission management stays with SUPER_ADMIN / ADMIN.
NON_GRANTABLE = frozenset({"users.manage"})
GRANTABLE = ALL_PERMISSIONS - NON_GRANTABLE


def _p(resource: str, *actions: str) -> set[str]:
    return {f"{resource}.{a}" for a in actions}


def _view(*resources: str) -> set[str]:
    return {f"{r}.view" for r in resources}


_WEBSITE_READ = _view("pages", "services", "team", "faqs", "legal", "navigation", "media",
                      "products", "product_categories", "projects", "project_categories", "careers")

ROLE_DEFAULTS: dict[str, frozenset[str]] = {
    # Unchanged behaviour of the original EDITOR role: drafts only, no delete/publish,
    # read-only legal/navigation/categories/settings, SEO metadata editing for review.
    Role.EDITOR: frozenset(
        _p("pages", "view", "edit")
        | {p for r in ("services", "team", "faqs", "products", "projects", "careers") for p in _p(r, "view", "create", "edit")}
        | _p("media", "view", "create", "edit")
        | _view("legal", "navigation", "product_categories", "project_categories", "site_settings")
        | _p("seo", "view", "edit", "export")
    ),
    Role.CONTENT_TEAM: frozenset(
        _p("pages", "view", "edit", "publish")
        | {p for r in ("services", "team", "faqs", "legal", "products", "projects") for p in _p(r, "view", "create", "edit", "publish")}
        | {p for r in ("navigation", "product_categories", "project_categories", "media") for p in _p(r, "view", "create", "edit")}
        | _p("seo", "view", "edit")
        | _view("site_settings")
    ),
    Role.SEO_TEAM: frozenset(
        _p("seo", "view", "edit", "publish", "export", "manage_settings")
        | _WEBSITE_READ
        | _view("site_settings")
    ),
    Role.SALES_TEAM: frozenset(
        _p("leads", "view", "create", "edit")
        | _p("proposals", "view", "create", "edit", "delete", "send")
        | _p("proposal_templates", *CRUD)
        | _p("proposal_settings", "manage_settings")
        | _p("client_organizations", "view", "create", "edit", "approve")
        | _p("client_users", "view", "edit")
        | _p("client_invitations", "view", "send")
        | _p("client_projects", "view", "create", "edit")
        | _view("client_documents", "client_approvals", "client_invoices", "inquiries", "services", "products", "projects", "site_settings")
    ),
    Role.SUPPORT_TEAM: frozenset(
        _p("client_support", "view", "edit")
        | _view("client_activity")
        | {"client_projects.view_assigned", "client_documents.view_assigned", "client_approvals.view_assigned"}
    ),
}

for _role, _perms in ROLE_DEFAULTS.items():  # catalogue integrity, checked at import
    assert _perms <= GRANTABLE, (_role, sorted(_perms - GRANTABLE))


def role_defaults(role: str | None) -> frozenset[str]:
    if role in FULL_ACCESS_ROLES:
        return ALL_PERMISSIONS
    return ROLE_DEFAULTS.get(role, frozenset())


# --------------------------------------------------------------------------
# Checks
# --------------------------------------------------------------------------

_CACHE_ATTR = "_tavqen_permissions"


def effective_permissions(user) -> frozenset[str]:
    """Role defaults plus valid individual grants. Cached on the user object for the
    request; ``User.save`` clears the cache so changes apply immediately."""
    role = role_of(user)
    if role not in STAFF_ROLES:
        return frozenset()
    cached = getattr(user, _CACHE_ATTR, None)
    if cached is not None:
        return cached
    perms = role_defaults(role)
    if role not in FULL_ACCESS_ROLES:
        perms = perms | (set(user.extra_permissions or []) & GRANTABLE)
    perms = frozenset(perms)
    setattr(user, _CACHE_ATTR, perms)
    return perms


def clear_cache(user) -> None:
    user.__dict__.pop(_CACHE_ATTR, None)


def has_perm(user, *codes: str) -> bool:
    """True if the user holds ANY of the given permissions."""
    perms = effective_permissions(user)
    return any(c in perms for c in codes)


def can_view(user, resource: str) -> bool:
    """Full or assigned-only read access to a resource."""
    return has_perm(user, f"{resource}.view", f"{resource}.view_assigned")


def has_full_view(user, resource: str) -> bool:
    return has_perm(user, f"{resource}.view")


def users_with(*codes: str):
    """Active staff holding any of ``codes`` (for assignee pickers and notifications)."""
    from apps.accounts.models import User

    candidates = User.objects.filter(is_active=True).exclude(role=Role.CLIENT).order_by("first_name", "email")
    return [u for u in candidates if has_perm(u, *codes)]


def users_with_queryset(*codes: str):
    from apps.accounts.models import User

    return User.objects.filter(pk__in=[u.pk for u in users_with(*codes)]).order_by("first_name", "email")


# --------------------------------------------------------------------------
# DRF integration
# --------------------------------------------------------------------------

_VIEWSET_ACTIONS = {"list": "view", "retrieve": "view", "create": "create", "update": "edit", "partial_update": "edit", "destroy": "delete"}


def required_permissions(request, view) -> tuple[str, ...]:
    """The permission(s) a request needs; any one of them is enough.

    The view declares ``permission_resource`` and may override actions with
    ``permission_actions``: keys are viewset action names or HTTP methods; values are an
    action (``"publish"``), a full code (``"seo.view"``) or a tuple of either.
    Defaults: safe methods -> view, create -> create, update -> edit, delete -> delete,
    any other POST -> edit.
    """
    resource = getattr(view, "permission_resource", None)
    if not resource:
        return ()
    mapping = getattr(view, "permission_actions", None) or {}
    action = getattr(view, "action", None)
    spec = None
    if action and action in mapping:
        spec = mapping[action]
    elif request.method in mapping:
        spec = mapping[request.method]
    elif request.method in SAFE_METHODS:
        spec = "view"
    elif action in _VIEWSET_ACTIONS:
        spec = _VIEWSET_ACTIONS[action]
    else:
        spec = {"DELETE": "delete"}.get(request.method, "edit")
    specs = spec if isinstance(spec, (tuple, list)) else (spec,)
    codes = [s if "." in s else f"{resource}.{s}" for s in specs]
    for code in codes:
        if code.split(".", 1)[0] not in RESOURCES:  # programming error, never user input
            raise ValueError(f"{view.__class__.__name__} refers to unknown resource in {code!r}")
    codes = [c for c in codes if c in ALL_PERMISSIONS]
    if not codes:
        # An operation this resource does not have (e.g. DELETE on a lead, publish on a
        # category): readers get through so the view answers 404/405 as before; nothing runs.
        res = RESOURCES[resource]
        codes = [f"{resource}.view"] if "view" in res.actions else [f"{resource}.{a}" for a in res.actions]
    for code in list(codes):
        r, a = code.split(".", 1)
        if a == "view" and "view_assigned" in RESOURCES[r].actions:
            codes.append(f"{r}.view_assigned")  # querysets narrow it to assigned records
    return tuple(codes)


class ResourcePermission(BasePermission):
    """Grants the request only if the user holds a permission required by the view."""

    message = "You do not have permission to do this."

    def has_permission(self, request, view):
        if not is_staff_user(request.user):
            return False
        codes = required_permissions(request, view)
        return bool(codes) and has_perm(request.user, *codes)


class StaffOnly(BasePermission):
    """Any internal account (account pages, dashboard). Content is filtered per permission."""

    message = "Staff access required."

    def has_permission(self, request, view):
        return is_staff_user(request.user)


def catalogue() -> dict:
    """The permission catalogue for the management UI, grouped by sidebar category."""
    return {
        "categories": [
            {
                "key": key,
                "label": label,
                "resources": [
                    {
                        "key": r,
                        "label": res.label,
                        "help": res.help,
                        "actions": [{"code": f"{r}.{a}", "action": a, "label": ACTION_LABELS[a], "grantable": f"{r}.{a}" in GRANTABLE}
                                    for a in res.actions],
                    }
                    for r, res in RESOURCES.items() if res.category == key
                ],
            }
            for key, label in CATEGORIES
        ],
        "role_defaults": {role: sorted(role_defaults(role)) for role in sorted(STAFF_ROLES)},
    }
