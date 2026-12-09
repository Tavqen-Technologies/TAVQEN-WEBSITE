"""CRM business logic.

* Inquiry -> lead (``create_lead_for_new_inquiry`` never raises: a CRM failure
  is logged and the inquiry is kept; ``manage.py sync_inquiry_leads`` repairs).
* Lead workflow: validated status transitions, assignment, activities,
  archive, organization association, follow-ups.

Every write records history rows, a SYSTEM timeline activity where useful and
an AuditLog entry. Views stay thin and call these functions.

The data migration ``0002_import_existing_inquiries`` applies the inquiry
mapping with frozen historical models; keep the two in step when changing it.
"""

from __future__ import annotations

import logging
from datetime import datetime, time, timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Min
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.core.access import users_with_queryset
from apps.inquiries.models import ProjectInquiry

from .models import FollowUp, Lead, LeadActivity, LeadAssignment, LeadSource, LeadStatus, LeadStatusChange
from .timeutils import business_now, business_tz

logger = logging.getLogger(__name__)

AUDIT_RESOURCE = "crm-lead"
FOLLOWUP_RESOURCE = "crm-followup"

# ---------------------------------------------------------------------------
# Inquiry -> lead
# ---------------------------------------------------------------------------

# Inquiry status -> initial lead status. "closed" means only that someone closed
# the message; whether it was won or lost is unknown, so it starts as NEW and
# gets a manual-review activity. Spam never becomes a lead automatically.
INQUIRY_STATUS_MAP = {
    ProjectInquiry.Status.NEW: LeadStatus.NEW,
    ProjectInquiry.Status.IN_PROGRESS: LeadStatus.CONTACTED,
    ProjectInquiry.Status.CLOSED: LeadStatus.NEW,
}

# Optional ``source_context`` values the public form may send. Anything else
# (or nothing) falls back to the website contact form - a source is never guessed.
SOURCE_CONTEXTS = {
    "product": LeadSource.PRODUCT_INQUIRY,
    "service": LeadSource.SERVICE_INQUIRY,
}

CLOSED_REVIEW_SUMMARY = "Manual review required: inquiry was closed before CRM migration"


def inquiry_reference(inquiry: ProjectInquiry) -> str:
    """Same reference the visitor received (see InquiryCreateView)."""
    return f"INQ-{inquiry.pk:05d}"


def source_from_context(context: object) -> str:
    key = str(context or "").strip().lower()[:40]
    return SOURCE_CONTEXTS.get(key, LeadSource.WEBSITE_CONTACT_FORM)


def subject_for(inquiry: ProjectInquiry) -> str:
    subject = inquiry.get_inquiry_type_display()
    if inquiry.project_type:
        subject = f"{subject}: {inquiry.get_project_type_display()}"
    return subject[:200]


def lead_from_inquiry(inquiry: ProjectInquiry, *, source: str = LeadSource.WEBSITE_CONTACT_FORM, request=None, event: str = "created_from_inquiry") -> Lead | None:
    """Create the lead for ``inquiry`` (idempotent). Returns None for spam.

    Call inside a transaction; raises on database errors.
    """
    if inquiry.status == ProjectInquiry.Status.SPAM:
        return None
    existing = Lead.objects.filter(inquiry=inquiry).first()
    if existing is not None:
        return existing

    ref = inquiry_reference(inquiry)
    status = INQUIRY_STATUS_MAP.get(inquiry.status, LeadStatus.NEW)
    lead = Lead.objects.create(
        inquiry=inquiry,
        contact_name=inquiry.name,
        email=inquiry.email,
        phone=inquiry.phone,
        company_name=inquiry.company,
        # inquiry.reference_url is an example/reference link, not necessarily the
        # company's own site, so it is not copied into ``website``.
        subject=subject_for(inquiry),
        service_interest=inquiry.project_type,
        description=inquiry.description,
        budget_range=inquiry.budget_range,
        timeline=inquiry.timeline,
        source=source,
        status=status,
    )
    LeadStatusChange.objects.create(
        lead=lead, from_status="", to_status=status,
        reason=f"Created from website inquiry {ref} (inquiry status: {inquiry.get_status_display()}).",
    )
    if inquiry.internal_notes.strip():
        LeadActivity.objects.create(
            lead=lead, kind=LeadActivity.Kind.NOTE, summary=f"Internal notes copied from inquiry {ref}",
            body=inquiry.internal_notes, occurred_at=inquiry.updated_at,
        )
    if inquiry.status == ProjectInquiry.Status.CLOSED:
        LeadActivity.objects.create(
            lead=lead, kind=LeadActivity.Kind.SYSTEM, summary=CLOSED_REVIEW_SUMMARY,
            body=(
                f"The original inquiry {ref} was marked Closed before the CRM existed. Its outcome "
                "(won, lost or not pursued) was not recorded, so this lead starts as New. Review it "
                "and set the correct status."
            ),
        )
    # The lead dates from when the inquiry arrived, not from when it was linked.
    now = timezone.now()
    Lead.objects.filter(pk=lead.pk).update(created_at=inquiry.created_at, last_activity_at=now)
    lead.created_at, lead.last_activity_at = inquiry.created_at, now
    record(request, AuditLog.Action.CREATE, AUDIT_RESOURCE, lead, {
        "event": event, "inquiry": ref, "source": source, "status": status,
    })
    return lead


def create_lead_for_new_inquiry(inquiry: ProjectInquiry, *, request=None, source_context: object = "") -> Lead | None:
    """Public-submission hook. Never raises; the inquiry is never lost."""
    try:
        with transaction.atomic():  # savepoint: a failure here leaves the inquiry insert intact
            return lead_from_inquiry(inquiry, source=source_from_context(source_context), request=request)
    except Exception:
        logger.exception("CRM: could not create a lead for inquiry %s; run `manage.py sync_inquiry_leads`.", inquiry.pk)
        return None


def inquiries_missing_leads():
    return ProjectInquiry.objects.exclude(status=ProjectInquiry.Status.SPAM).filter(lead__isnull=True).order_by("created_at", "pk")


# ---------------------------------------------------------------------------
# Staff helpers and notifications
# ---------------------------------------------------------------------------


def crm_staff_queryset():
    """Who may be assigned leads and follow-ups: active staff who can work leads (leads.edit)."""
    return users_with_queryset("leads.edit")


def staff_name(user) -> str:
    return (user.get_full_name() or user.email) if user else ""


def admin_url(path: str) -> str:
    return f"{settings.SITE_URL}{path}"


def email_staff(subject: str, body: str, users=(), *, include_team: bool = False) -> bool:
    """Best-effort email to staff after the current transaction commits.

    Uses the existing SMTP helper (apps.core.utils.notify): when SMTP is not
    configured nothing is sent and nothing fails. Never raises.
    """
    from apps.core.utils import notify

    recipients = {u.email for u in users if u and u.is_active and u.email}
    if include_team:
        recipients.update(settings.NOTIFY_EMAILS or [])
    if not recipients:
        return False
    transaction.on_commit(lambda: notify(subject, body, sorted(recipients)))
    return settings.EMAIL_ENABLED


# ---------------------------------------------------------------------------
# Timeline
# ---------------------------------------------------------------------------

CONTACT_KINDS = {LeadActivity.Kind.CALL, LeadActivity.Kind.MEETING, LeadActivity.Kind.EMAIL}


def add_activity(lead: Lead, kind: str, summary: str, body: str = "", *, actor=None, occurred_at: datetime | None = None) -> LeadActivity:
    occurred_at = occurred_at or timezone.now()
    activity = LeadActivity.objects.create(
        lead=lead, kind=kind, summary=summary[:200], body=body, occurred_at=occurred_at, created_by=actor,
    )
    updates = {"last_activity_at": timezone.now(), "updated_at": timezone.now()}
    if kind in CONTACT_KINDS and (lead.last_contacted_at is None or occurred_at > lead.last_contacted_at):
        updates["last_contacted_at"] = occurred_at
    Lead.objects.filter(pk=lead.pk).update(**updates)
    for k, v in updates.items():
        setattr(lead, k, v)
    return activity


def system_activity(lead: Lead, summary: str, body: str = "", actor=None) -> LeadActivity:
    return add_activity(lead, LeadActivity.Kind.SYSTEM, summary, body, actor=actor)


def log_activity(lead: Lead, *, kind: str, summary: str, body: str, occurred_at, actor, request) -> LeadActivity:
    if kind == LeadActivity.Kind.SYSTEM:
        raise ValidationError({"kind": "System activities are recorded automatically."})
    with transaction.atomic():
        activity = add_activity(lead, kind, summary, body, actor=actor, occurred_at=occurred_at)
        record(request, AuditLog.Action.UPDATE, AUDIT_RESOURCE, lead, {"event": "activity_added", "kind": kind, "activity": activity.pk})
    return activity


# ---------------------------------------------------------------------------
# Status workflow
# ---------------------------------------------------------------------------

S = LeadStatus
TERMINAL = {S.WON, S.LOST}
OPEN_STATUSES = [s for s in S.values if s not in TERMINAL]

# Manual transitions staff may make. Leaving WON / LOST is a "reopen" and
# always requires a reason.
ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    S.NEW: {S.CONTACTED, S.QUALIFIED, S.LOST},
    S.CONTACTED: {S.QUALIFIED, S.LOST},
    S.QUALIFIED: {S.PROPOSAL_PREP, S.LOST},
    S.PROPOSAL_PREP: {S.PROPOSAL_SENT, S.QUALIFIED, S.LOST},
    S.PROPOSAL_SENT: {S.NEGOTIATION, S.WON, S.LOST, S.PROPOSAL_PREP},
    S.NEGOTIATION: {S.WON, S.LOST, S.PROPOSAL_PREP},
    S.WON: {S.CONTACTED, S.QUALIFIED, S.PROPOSAL_PREP, S.NEGOTIATION, S.LOST},
    S.LOST: {S.CONTACTED, S.QUALIFIED, S.PROPOSAL_PREP, S.NEGOTIATION, S.WON},
}


def allowed_transitions(lead: Lead) -> list[str]:
    return [s for s in S.values if s in ALLOWED_TRANSITIONS.get(lead.status, set())]


def _apply_status(lead: Lead, to_status: str, *, actor, reason: str, request, system: bool, event: str) -> Lead:
    old = lead.status
    now = timezone.now()
    lead.status = to_status
    fields = ["status", "updated_at"]
    if to_status == S.WON:
        lead.won_at, lead.lost_at = now, None
        lead.outcome_reason = reason
        fields += ["won_at", "lost_at", "outcome_reason"]
    elif to_status == S.LOST:
        lead.lost_at, lead.won_at = now, None
        lead.outcome_reason = reason
        fields += ["won_at", "lost_at", "outcome_reason"]
    elif old in TERMINAL:  # reopened: the outcome history stays in LeadStatusChange
        lead.won_at = lead.lost_at = None
        lead.outcome_reason = ""
        fields += ["won_at", "lost_at", "outcome_reason"]
    lead.save(update_fields=fields)
    LeadStatusChange.objects.create(lead=lead, from_status=old, to_status=to_status, reason=reason, changed_by=actor)
    label_old, label_new = S(old).label, S(to_status).label
    summary = f"Status changed from {label_old} to {label_new}" + (" (automatic)" if system else "")
    system_activity(lead, summary, reason, actor=actor)
    record(request, AuditLog.Action.UPDATE, AUDIT_RESOURCE, lead, {"event": event, "status": [old, to_status], "reason": reason[:200], "system": system})
    return lead


def change_status(lead: Lead, to_status: str, *, actor, request=None, reason: str = "") -> Lead:
    reason = (reason or "").strip()
    if to_status not in S.values:
        raise ValidationError({"to_status": "Choose a valid status."})
    with transaction.atomic():
        lead = Lead.objects.select_for_update().get(pk=lead.pk)
        if lead.archived_at:
            raise ValidationError({"to_status": "Restore this lead from the archive before changing its status."})
        if to_status == lead.status:
            raise ValidationError({"to_status": f"The lead is already {S(to_status).label}."})
        if to_status not in ALLOWED_TRANSITIONS.get(lead.status, set()):
            raise ValidationError({"to_status": f"A {S(lead.status).label} lead cannot move to {S(to_status).label}."})
        if lead.status in TERMINAL and not reason:
            raise ValidationError({"reason": f"Explain why this {S(lead.status).label.lower()} lead is being reopened."})
        return _apply_status(lead, to_status, actor=actor, reason=reason, request=request, system=False,
                             event="reopened" if lead.status in TERMINAL else "status_changed")


def system_advance(lead: Lead, to_status: str, *, from_statuses: set[str], reason: str, request=None, actor=None) -> bool:
    """Move a lead automatically (proposal events), only from the given earlier
    stages. Never leaves WON / LOST and never moves backwards. Returns True if
    the status changed. Call inside a transaction."""
    lead = Lead.objects.select_for_update().get(pk=lead.pk)
    if lead.status == to_status or lead.status in TERMINAL or lead.status not in from_statuses or lead.archived_at:
        return False
    _apply_status(lead, to_status, actor=actor, reason=reason, request=request, system=True, event="status_synced")
    return True


# ---------------------------------------------------------------------------
# Creation, editing, assignment, archive, organization
# ---------------------------------------------------------------------------


def validate_assignee(user):
    if user is not None and not crm_staff_queryset().filter(pk=user.pk).exists():
        raise ValidationError({"assigned_to": "Leads can only be assigned to active staff who work on leads."})


def create_manual_lead(data: dict, *, actor, request=None) -> Lead:
    assignee = data.pop("assigned_to", None)
    note = data.pop("initial_note", "")
    if data.get("source") == LeadSource.WEBSITE_CONTACT_FORM:
        raise ValidationError({"source": "Website contact form leads are created automatically from real submissions."})
    validate_assignee(assignee)
    with transaction.atomic():
        lead = Lead.objects.create(**data, status=S.NEW, created_by=actor, last_activity_at=timezone.now())
        LeadStatusChange.objects.create(lead=lead, from_status="", to_status=S.NEW, reason="Lead created manually.", changed_by=actor)
        system_activity(lead, "Lead created manually", actor=actor)
        if note.strip():
            add_activity(lead, LeadActivity.Kind.NOTE, "Initial note", note, actor=actor)
        record(request, AuditLog.Action.CREATE, AUDIT_RESOURCE, lead, {"event": "created_manually", "source": lead.source})
        if assignee is not None:
            assign_lead(lead, assignee, actor=actor, request=request, note="")
    return lead


EDIT_LABELS = {
    "contact_name": "name", "email": "email", "phone": "phone", "company_name": "company", "website": "website",
    "subject": "subject", "service_interest": "service interest", "description": "description",
    "budget_range": "budget", "timeline": "timeline", "priority": "priority", "source": "source",
}


def update_lead(lead: Lead, data: dict, *, actor, request=None) -> Lead:
    if "source" in data and data["source"] != lead.source:
        if lead.inquiry_id:
            raise ValidationError({"source": "The source of a lead created from a website inquiry cannot be changed."})
        if data["source"] == LeadSource.WEBSITE_CONTACT_FORM:
            raise ValidationError({"source": "Only real website submissions use this source."})
    changed = {k: v for k, v in data.items() if getattr(lead, k) != v}
    if not changed:
        return lead
    with transaction.atomic():
        old = {k: getattr(lead, k) for k in changed}
        for k, v in changed.items():
            setattr(lead, k, v)
        lead.save(update_fields=[*changed, "updated_at"])
        names = ", ".join(EDIT_LABELS.get(k, k) for k in changed)
        system_activity(lead, f"Lead details updated: {names}", actor=actor)
        record(request, AuditLog.Action.UPDATE, AUDIT_RESOURCE, lead, {
            "event": "details_updated",
            **{k: [str(old[k])[:120], str(v)[:120]] for k, v in changed.items() if k != "description"},
            **({"description": "updated"} if "description" in changed else {}),
        })
    return lead


def assign_lead(lead: Lead, user, *, actor, request=None, note: str = "") -> Lead:
    validate_assignee(user)
    with transaction.atomic():
        lead = Lead.objects.select_for_update().get(pk=lead.pk)
        previous = lead.assigned_to
        if (previous.pk if previous else None) == (user.pk if user else None):
            raise ValidationError({"assigned_to": "The lead is already assigned to this person." if user else "The lead is already unassigned."})
        lead.assigned_to = user
        lead.save(update_fields=["assigned_to", "updated_at"])
        LeadAssignment.objects.create(lead=lead, from_user=previous, to_user=user, assigned_by=actor, note=note)
        if user is None:
            summary = f"Unassigned (was {staff_name(previous)})"
        elif previous is None:
            summary = f"Assigned to {staff_name(user)}"
        else:
            summary = f"Reassigned from {staff_name(previous)} to {staff_name(user)}"
        system_activity(lead, summary, note, actor=actor)
        record(request, AuditLog.Action.UPDATE, AUDIT_RESOURCE, lead, {
            "event": "reassigned" if previous else "assigned",
            "assigned_to": [previous.email if previous else None, user.email if user else None],
        })
        if user is not None and user != actor:
            email_staff(
                f"Lead assigned to you: {lead.lead_number} {lead.contact_name}",
                f"{staff_name(actor) or 'A colleague'} assigned you a lead.\n\n"
                f"{lead.lead_number} - {lead.contact_name}" + (f" ({lead.company_name})" if lead.company_name else "") +
                f"\nStatus: {lead.get_status_display()}\n" + (f"\nNote: {note}\n" if note else "") +
                f"\nOpen in the CMS: {admin_url(f'/admin/crm/leads/{lead.pk}')}\n",
                [user],
            )
    return lead


def archive_lead(lead: Lead, *, actor, request=None, reason: str = "") -> Lead:
    if lead.archived_at:
        raise ValidationError({"detail": "This lead is already archived."})
    with transaction.atomic():
        lead.archived_at, lead.archived_by = timezone.now(), actor
        lead.save(update_fields=["archived_at", "archived_by", "updated_at"])
        system_activity(lead, "Lead archived", reason, actor=actor)
        record(request, AuditLog.Action.ARCHIVE, AUDIT_RESOURCE, lead, {"event": "archived", "reason": reason[:200]})
    return lead


def unarchive_lead(lead: Lead, *, actor, request=None) -> Lead:
    if not lead.archived_at:
        raise ValidationError({"detail": "This lead is not archived."})
    with transaction.atomic():
        lead.archived_at, lead.archived_by = None, None
        lead.save(update_fields=["archived_at", "archived_by", "updated_at"])
        system_activity(lead, "Lead restored from the archive", actor=actor)
        record(request, AuditLog.Action.UPDATE, AUDIT_RESOURCE, lead, {"event": "unarchived"})
    return lead


def organization_matches(lead: Lead):
    """Existing Client Portal organizations that may be the same client (avoid duplicates)."""
    from django.db.models import Q

    from apps.client_portal.models import ClientOrganization

    q = Q(primary_contact_email__iexact=lead.email)
    domain = lead.email.rsplit("@", 1)[-1].lower() if "@" in lead.email else ""
    public_domains = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "proton.me", "protonmail.com", "live.com", "aol.com", "rediffmail.com"}
    if domain and domain not in public_domains:
        q |= Q(primary_contact_email__iendswith=f"@{domain}") | Q(website__icontains=domain)
    if lead.company_name.strip():
        q |= Q(organization_name__iexact=lead.company_name.strip())
    return ClientOrganization.objects.filter(q).order_by("organization_name")[:10]


def link_organization(lead: Lead, organization, *, actor, request=None) -> Lead:
    if lead.organization_id == getattr(organization, "pk", None):
        raise ValidationError({"organization": "This organization is already linked."})
    with transaction.atomic():
        old = lead.organization
        lead.organization = organization
        lead.save(update_fields=["organization", "updated_at"])
        if organization is None:
            system_activity(lead, f"Client organization unlinked ({old})", actor=actor)
        else:
            system_activity(lead, f"Linked to client organization {organization.organization_name}",
                            "Association only. Approval and invitations stay in Client Management.", actor=actor)
        record(request, AuditLog.Action.UPDATE, AUDIT_RESOURCE, lead, {
            "event": "organization_linked" if organization else "organization_unlinked",
            "organization": [getattr(old, "pk", None), getattr(organization, "pk", None)],
        })
    return lead


# ---------------------------------------------------------------------------
# Follow-ups
# ---------------------------------------------------------------------------


def day_bounds(day=None) -> tuple[datetime, datetime]:
    """[start, end) of a business day as aware datetimes."""
    tz = business_tz()
    day = day or business_now().date()
    start = datetime.combine(day, time.min, tzinfo=tz)
    return start, start + timedelta(days=1)


def follow_up_bucket(fu: FollowUp, now: datetime | None = None) -> str:
    if fu.status != FollowUp.Status.PENDING:
        return fu.status.lower()
    now = now or timezone.now()
    _, end_today = day_bounds()
    if fu.due_at < now:
        return "overdue"
    if fu.due_at < end_today:
        return "today"
    return "upcoming"


def bucket_filter(qs, bucket: str):
    now = timezone.now()
    _, end_today = day_bounds()
    pending = qs.filter(status=FollowUp.Status.PENDING)
    if bucket == "overdue":
        return pending.filter(due_at__lt=now)
    if bucket == "today":
        return pending.filter(due_at__gte=now, due_at__lt=end_today)
    if bucket == "upcoming":
        return pending.filter(due_at__gte=end_today)
    if bucket == "pending":
        return pending
    return qs


def refresh_next_follow_up(lead: Lead) -> None:
    nxt = lead.follow_ups.filter(status=FollowUp.Status.PENDING).aggregate(m=Min("due_at"))["m"]
    Lead.objects.filter(pk=lead.pk).update(next_follow_up_at=nxt)
    lead.next_follow_up_at = nxt


def _fmt(dt: datetime) -> str:
    return timezone.localtime(dt, business_tz()).strftime("%d %b %Y, %H:%M")


def create_follow_up(lead: Lead, *, due_at, description: str, assigned_to, actor, request=None) -> FollowUp:
    validate_assignee(assigned_to)
    if lead.archived_at:
        raise ValidationError({"lead": "Restore this lead from the archive before scheduling follow-ups."})
    with transaction.atomic():
        fu = FollowUp.objects.create(lead=lead, due_at=due_at, description=description, assigned_to=assigned_to, created_by=actor)
        refresh_next_follow_up(lead)
        who = f" for {staff_name(assigned_to)}" if assigned_to else ""
        system_activity(lead, f"Follow-up scheduled{who}: {_fmt(due_at)}", description, actor=actor)
        record(request, AuditLog.Action.CREATE, FOLLOWUP_RESOURCE, fu, {"event": "created", "lead": lead.pk, "due_at": due_at.isoformat()})
    return fu


def update_follow_up(fu: FollowUp, data: dict, *, actor, request=None) -> FollowUp:
    if fu.status != FollowUp.Status.PENDING:
        raise ValidationError({"status": "Only pending follow-ups can be edited."})
    if "assigned_to" in data:
        validate_assignee(data["assigned_to"])
    changed = {k: v for k, v in data.items() if getattr(fu, k) != v}
    if not changed:
        return fu
    with transaction.atomic():
        for k, v in changed.items():
            setattr(fu, k, v)
        if "due_at" in changed:
            fu.reminder_sent_at = None  # rescheduled: remind again at the new time
        fu.save()
        refresh_next_follow_up(fu.lead)
        if "due_at" in changed:
            system_activity(fu.lead, f"Follow-up rescheduled to {_fmt(fu.due_at)}", fu.description, actor=actor)
        record(request, AuditLog.Action.UPDATE, FOLLOWUP_RESOURCE, fu, {"event": "updated", **{k: str(v)[:120] for k, v in changed.items()}})
    return fu


def complete_follow_up(fu: FollowUp, *, actor, outcome: str = "", request=None) -> FollowUp:
    if fu.status != FollowUp.Status.PENDING:
        raise ValidationError({"status": "This follow-up is not pending."})
    with transaction.atomic():
        fu.status, fu.completed_at, fu.completed_by, fu.outcome = FollowUp.Status.COMPLETED, timezone.now(), actor, outcome
        fu.save()
        refresh_next_follow_up(fu.lead)
        system_activity(fu.lead, "Follow-up completed", outcome or fu.description, actor=actor)
        record(request, AuditLog.Action.UPDATE, FOLLOWUP_RESOURCE, fu, {"event": "completed", "lead": fu.lead_id})
    return fu


def cancel_follow_up(fu: FollowUp, *, actor, reason: str = "", request=None) -> FollowUp:
    if fu.status != FollowUp.Status.PENDING:
        raise ValidationError({"status": "This follow-up is not pending."})
    with transaction.atomic():
        fu.status, fu.cancelled_at, fu.cancelled_by = FollowUp.Status.CANCELLED, timezone.now(), actor
        if reason:
            fu.outcome = reason
        fu.save()
        refresh_next_follow_up(fu.lead)
        system_activity(fu.lead, "Follow-up cancelled", reason, actor=actor)
        record(request, AuditLog.Action.UPDATE, FOLLOWUP_RESOURCE, fu, {"event": "cancelled", "lead": fu.lead_id})
    return fu


def send_due_follow_up_reminders(now: datetime | None = None) -> dict:
    """Email each due follow-up once (reminder_sent_at). Without SMTP nothing is
    sent and nothing is marked, so reminders go out once email is configured;
    the CRM dashboard shows due follow-ups either way."""
    from apps.core.utils import notify

    now = now or timezone.now()
    due = FollowUp.objects.filter(status=FollowUp.Status.PENDING, due_at__lte=now, reminder_sent_at__isnull=True,
                                  lead__archived_at__isnull=True).select_related("lead", "assigned_to", "lead__assigned_to")
    result = {"due": due.count(), "sent": 0, "skipped_no_recipient": 0, "email_enabled": settings.EMAIL_ENABLED}
    if not settings.EMAIL_ENABLED:
        return result
    for fu in due:
        person = fu.assigned_to or fu.lead.assigned_to
        recipients = [person.email] if person and person.is_active else list(settings.NOTIFY_EMAILS or [])
        if not recipients:
            result["skipped_no_recipient"] += 1
            continue
        lead = fu.lead
        sent = notify(
            f"Follow-up due: {lead.lead_number} {lead.contact_name}",
            f"A follow-up is due ({_fmt(fu.due_at)}, {settings.CRM_TIME_ZONE}).\n\n{fu.description}\n\n"
            f"Lead: {lead.lead_number} - {lead.contact_name}" + (f" ({lead.company_name})" if lead.company_name else "") +
            f"\nOpen in the CMS: {admin_url(f'/admin/crm/leads/{lead.pk}')}\n",
            recipients,
        )
        if sent:
            FollowUp.objects.filter(pk=fu.pk, reminder_sent_at__isnull=True).update(reminder_sent_at=now)
            result["sent"] += 1
    return result
