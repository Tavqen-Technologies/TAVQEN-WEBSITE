"""Client-facing activity feed.

Built on demand from the business records a membership may already see (the
same scoped querysets the rest of the client API uses), so it can never reveal
more than the individual pages do and never duplicates the audit log. Staff-only
events (internal notes, drafts, internal projects, private documents, staff
names beyond first name) are never included.
"""

from __future__ import annotations

from datetime import datetime

from .models import (
    ClientApprovalResponse,
    ClientMembership,
    ClientPayment,
    ProjectMilestone,
    ProjectUpdate,
    SupportMessage,
)
from .permissions import approvals_for, capabilities, documents_for, invoices_for, project_overview_for, projects_for, tickets_for

PER_SOURCE = 30


def _item(kind: str, pk, at: datetime | None, title: str, link: str, project=None, detail: str = "") -> dict | None:
    if at is None:
        return None
    return {
        "id": f"{kind}:{pk}",
        "kind": kind,
        "title": title,
        "detail": detail,
        "at": at,
        "link": link,
        "project": {"id": project.pk, "project_name": project.project_name} if project is not None else None,
    }


def _staff_first_name(user) -> str:
    return f"{user.first_name} at Tavqen" if user is not None and user.first_name else "Tavqen"


def feed(m: ClientMembership, *, limit: int = 30, project_id: int | None = None) -> list[dict]:
    caps = capabilities(m)
    full = projects_for(m)
    overview = project_overview_for(m)
    if project_id is not None:
        full = full.filter(pk=project_id)
        overview = overview.filter(pk=project_id)
    items: list[dict | None] = []

    for u in ProjectUpdate.objects.filter(project__in=full, visibility=ProjectUpdate.Visibility.CLIENT).select_related("project").order_by("-published_at")[:PER_SOURCE]:
        items.append(_item("update_published", u.pk, u.published_at, u.title, f"/client/projects/{u.project_id}", u.project, "Project update published"))

    for ms in ProjectMilestone.objects.filter(project__in=overview, status=ProjectMilestone.Status.COMPLETED).select_related("project").order_by("-completed_at")[:PER_SOURCE]:
        items.append(_item("milestone_completed", ms.pk, ms.completed_at, ms.title, f"/client/projects/{ms.project_id}", ms.project, "Milestone completed"))

    docs = documents_for(m).select_related("project")
    if project_id is not None:
        docs = docs.filter(project_id=project_id)
    for d in docs.order_by("-uploaded_at")[:PER_SOURCE]:
        detail = f"New version (v{d.version_number}) shared" if d.version_number > 1 else "Document shared"
        items.append(_item("document_shared", d.pk, d.uploaded_at, d.title, "/client/documents", d.project, detail))

    approvals = approvals_for(m).filter(project__in=full).select_related("project")
    for a in approvals.order_by("-requested_at")[:PER_SOURCE]:
        items.append(_item("approval_requested", a.pk, a.requested_at, a.title, f"/client/approvals?focus={a.pk}", a.project, "Approval requested"))
    for r in ClientApprovalResponse.objects.filter(approval__in=approvals).select_related("approval__project", "responded_by").order_by("-created_at")[:PER_SOURCE]:
        who = (r.responded_by.get_full_name() or r.responded_by.first_name) if r.responded_by else "A former member"
        items.append(_item("approval_response", r.pk, r.created_at, r.approval.title, f"/client/approvals?focus={r.approval_id}", r.approval.project,
                           f"{r.get_decision_display()} by {who}"))

    if "view_invoices" in caps:
        invoices = invoices_for(m).select_related("project")
        if project_id is not None:
            invoices = invoices.filter(project_id=project_id)
        for inv in invoices.order_by("-issued_at")[:PER_SOURCE]:
            items.append(_item("invoice_issued", inv.pk, inv.issued_at, f"Invoice {inv.invoice_number}", f"/client/invoices/{inv.pk}", inv.project, "Invoice issued"))
        for p in ClientPayment.objects.filter(invoice__in=invoices).select_related("invoice__project").order_by("-created_at")[:PER_SOURCE]:
            items.append(_item("payment_recorded", p.pk, p.created_at, f"Invoice {p.invoice.invoice_number}", f"/client/invoices/{p.invoice_id}",
                               p.invoice.project, "Payment recorded"))

    tickets = tickets_for(m)
    if project_id is not None:
        tickets = tickets.filter(project_id=project_id)
    for msg in (SupportMessage.objects.filter(ticket__in=tickets, from_staff=True, is_internal=False)
                .select_related("ticket__project", "sender").order_by("-created_at")[:PER_SOURCE]):
        items.append(_item("support_reply", msg.pk, msg.created_at, msg.ticket.subject, f"/client/support/{msg.ticket_id}", msg.ticket.project,
                           f"{_staff_first_name(msg.sender)} replied · {msg.ticket.ticket_number}"))

    if project_id is None:
        for mem in (ClientMembership.objects.filter(organization=m.organization, status=ClientMembership.Status.ACTIVE)
                    .select_related("user").order_by("-joined_at")[:10]):
            name = mem.user.get_full_name() or mem.user.first_name or "A new member"
            items.append(_item("member_joined", mem.pk, mem.joined_at, f"{name} joined the organization", "/client/organization/members",
                               None, mem.get_role_display()))

    out = sorted((i for i in items if i), key=lambda i: i["at"], reverse=True)
    return out[:limit]
