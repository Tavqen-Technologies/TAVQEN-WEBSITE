"""Proposal business logic (views stay thin).

Status workflow
---------------
Staff (manual):  DRAFT -> INTERNAL_REVIEW -> APPROVED  (either can go back to DRAFT)
                 DRAFT / INTERNAL_REVIEW / APPROVED / SENT / VIEWED -> WITHDRAWN (reason required)
Send action:     APPROVED -> SENT (locks the version, stores its PDF, issues a link)
Client (link):   SENT -> VIEWED (first open), SENT/VIEWED -> ACCEPTED | REJECTED
System:          SENT/VIEWED -> EXPIRED once the valid-until date has passed
Revise action:   SENT / VIEWED / REJECTED / EXPIRED / WITHDRAWN -> new version in DRAFT
                 (previous version locked and kept; its links revoked)
ACCEPTED is final for the proposal.

Client link validity
--------------------
* A link can be OPENED while it is not revoked, now < link.expires_at
  (issued for ProposalSettings.link_expiry_days), and its version is still the
  proposal's current version.
* A client can RESPOND only if, in addition, the proposal is SENT or VIEWED,
  today (CRM business time zone) is on or before the version's valid_until,
  and that version has no response yet.
Revising or withdrawing revokes every live link, so an old link can never act
on a newer version.

CRM sync (automatic, only forward, never out of WON/LOST - see crm.services.system_advance)
---------------------------------------------------------------------------------------
created  -> lead PROPOSAL_PREP (from NEW / CONTACTED / QUALIFIED)
sent     -> lead PROPOSAL_SENT (from NEW ... PROPOSAL_PREP)
revised after sending -> lead NEGOTIATION (from PROPOSAL_SENT)
accepted -> lead WON (from PROPOSAL_PREP / PROPOSAL_SENT / NEGOTIATION)
rejected -> no status change (the team decides); a timeline entry is added.
Nothing here creates organizations, client accounts, invitations or projects.
"""

from __future__ import annotations

import hashlib
import logging
import secrets
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.core.utils import client_ip
from apps.crm import services as crm
from apps.crm.models import Lead, LeadStatus
from apps.crm.timeutils import business_today

from . import pricing
from .models import (
    LinkDelivery,
    PaymentScheduleItem,
    Proposal,
    ProposalAccessLink,
    ProposalComment,
    ProposalDeliverable,
    ProposalLineItem,
    ProposalPhase,
    ProposalResponse,
    ProposalSettings,
    ProposalStatus,
    ProposalStatusChange,
    ProposalTax,
    ProposalTemplate,
    ProposalVersion,
    ResponseDecision,
    TaxRate,
)
from .serializers import ACK_TEXT, TEXT_FIELDS, VersionInputSerializer, version_content

logger = logging.getLogger(__name__)

RESOURCE = "proposal"
P = ProposalStatus
MANUAL_TRANSITIONS: dict[str, set[str]] = {
    P.DRAFT: {P.INTERNAL_REVIEW, P.WITHDRAWN},
    P.INTERNAL_REVIEW: {P.APPROVED, P.DRAFT, P.WITHDRAWN},
    P.APPROVED: {P.DRAFT, P.WITHDRAWN},
    P.SENT: {P.WITHDRAWN},
    P.VIEWED: {P.WITHDRAWN},
}
REVISABLE = {P.SENT, P.VIEWED, P.REJECTED, P.EXPIRED, P.WITHDRAWN}
CLIENT_OPEN = {P.SENT, P.VIEWED}

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def new_token() -> tuple[str, str]:
    raw = secrets.token_urlsafe(32)  # 256 bits
    return raw, hash_token(raw)


def proposal_link(raw: str) -> str:
    return f"{settings.SITE_URL}/proposal/{raw}"


def _label(proposal: Proposal) -> str:
    v = proposal.current_version
    return f"{proposal.proposal_number} v{v.version_number}" if v else str(proposal.proposal_number)


def _set_status(proposal: Proposal, to: str, *, actor=None, reason: str = "", actor_label: str = "", version=None) -> None:
    old = proposal.status
    proposal.status = to
    proposal.save(update_fields=["status", "updated_at"])
    ProposalStatusChange.objects.create(
        proposal=proposal, version=version or proposal.current_version, from_status=old, to_status=to,
        reason=reason, changed_by=actor, actor_label=actor_label,
    )


def _lead_event(proposal: Proposal, summary: str, body: str = "", actor=None) -> None:
    crm.system_activity(proposal.lead, summary, body, actor=actor)


def is_editable(proposal: Proposal) -> bool:
    v = proposal.current_version
    return bool(v and not v.is_locked and proposal.status == P.DRAFT)


def readiness(version: ProposalVersion) -> list[str]:
    """What must be fixed before review, approval or sending."""
    from .serializers import schedule_state

    problems = []
    if not version.client_email:
        problems.append("Add the client's email address.")
    if not version.client_name:
        problems.append("Add the client's name.")
    items = list(version.line_items.all())
    if not items:
        problems.append("Add at least one priced item.")
    elif version.total <= 0 and not any(i.billing != "ONE_TIME" and not i.is_optional and i.line_total > 0 for i in items):
        problems.append("The total must be greater than zero (optional items do not count towards it).")
    if not version.valid_until:
        problems.append("Set a valid-until date.")
    elif version.valid_until < business_today():
        problems.append("The valid-until date has passed.")
    if not schedule_state(version)["balanced"]:
        problems.append("The payment schedule must add up to 100% (or to the total).")
    return problems


# ---------------------------------------------------------------------------
# Content and pricing
# ---------------------------------------------------------------------------


def _resolve_taxes(version: ProposalVersion | None, ids: list[int]) -> list[tuple[TaxRate | None, pricing.TaxLine]]:
    existing = {t.tax_rate_id: t for t in version.taxes.all()} if version else {}
    rates = {t.pk: t for t in TaxRate.objects.filter(pk__in=ids)}
    out = []
    for tid in ids:
        rate = rates.get(tid)
        if rate is None:
            raise ValidationError({"tax_rates": [f"Tax #{tid} does not exist."]})
        if not rate.is_active:
            snap = existing.get(tid)
            if snap is None:
                raise ValidationError({"tax_rates": [f"{rate.name} is inactive."]})
            out.append((rate, pricing.TaxLine(snap.name, snap.rate)))  # keep the draft's earlier snapshot
            continue
        out.append((rate, pricing.TaxLine(rate.name, rate.rate)))
    return out


def apply_content(version: ProposalVersion, data: dict, *, snapshot_from: ProposalVersion | None = None) -> ProposalVersion:
    """Replace a version's body, items, taxes and schedule; compute every total.

    ``data`` is validated VersionInputSerializer/ContentSerializer output.
    """
    if version.is_locked:
        raise ValidationError({"detail": "This version has been sent and can no longer change. Create a revision instead."})
    items = data.get("line_items", [])
    schedule = data.get("payment_schedule", [])
    # Inactive taxes may stay only where an earlier snapshot exists (this draft, or the version being revised).
    taxes = _resolve_taxes(snapshot_from or (version if version.pk else None), data.get("tax_rates", []))
    totals = pricing.calculate(
        items=[pricing.Item(Decimal(i["quantity"]), Decimal(i["unit_price"]), Decimal(i.get("discount_percent") or 0),
                            bool(i.get("is_optional")), i.get("billing") or "ONE_TIME") for i in items],
        discount_type=data.get("discount_type", "NONE"),
        discount_value=Decimal(data.get("discount_value") or 0),
        taxes=[t for _, t in taxes],
        schedule=[pricing.ScheduleLine(s["description"], Decimal(s["percentage"]) if s.get("percentage") is not None else None,
                                       Decimal(s["amount"]) if s.get("amount") is not None else None, s.get("due_condition", "")) for s in schedule],
    )
    for f in ["title", "client_name", "client_company", "client_email", *TEXT_FIELDS, "valid_until", "currency"]:
        if f in data and (data[f] or f not in {"title", "currency"}):
            setattr(version, f, data[f])
    if "sections" in data:
        version.sections = data["sections"] or {}
    version.discount_type = data.get("discount_type", "NONE")
    version.discount_value = Decimal(data.get("discount_value") or 0)
    version.subtotal, version.discount_amount = totals.subtotal, totals.discount_amount
    version.taxable_amount, version.tax_total, version.total = totals.taxable_amount, totals.tax_total, totals.total
    version.save()

    version.line_items.all().delete()
    version.deliverables.all().delete()
    version.phases.all().delete()
    version.taxes.all().delete()
    version.payment_schedule.all().delete()
    ProposalLineItem.objects.bulk_create([
        ProposalLineItem(version=version, name=i["name"], description=i.get("description", ""), category=i.get("category", "SERVICE"),
                         quantity=Decimal(i["quantity"]), unit=i.get("unit", ""), unit_price=Decimal(i["unit_price"]),
                         discount_percent=Decimal(i.get("discount_percent") or 0), is_optional=bool(i.get("is_optional")),
                         billing=i.get("billing") or "ONE_TIME", line_total=totals.line_totals[n], display_order=n)
        for n, i in enumerate(items)
    ])
    ProposalDeliverable.objects.bulk_create([
        ProposalDeliverable(version=version, title=d["title"], description=d.get("description", ""), quantity=d.get("quantity", ""), display_order=n)
        for n, d in enumerate(data.get("deliverables", []))
    ])
    ProposalPhase.objects.bulk_create([
        ProposalPhase(version=version, name=p["name"], description=p.get("description", ""), duration=p.get("duration", ""),
                      sequence=p.get("sequence", ""), display_order=n)
        for n, p in enumerate(data.get("phases", []))
    ])
    ProposalTax.objects.bulk_create([
        ProposalTax(version=version, tax_rate=rate, name=line.name, rate=line.rate, amount=totals.taxes[n].amount, display_order=n)
        for n, (rate, line) in enumerate(taxes)
    ])
    PaymentScheduleItem.objects.bulk_create([
        PaymentScheduleItem(version=version, description=s["description"],
                            percentage=Decimal(s["percentage"]) if s.get("percentage") is not None else None,
                            amount=totals.schedule_amounts[n], due_condition=s.get("due_condition", ""), display_order=n)
        for n, s in enumerate(schedule)
    ])
    if version.proposal.title != version.title:
        Proposal.objects.filter(pk=version.proposal_id).update(title=version.title)
        version.proposal.title = version.title
    return version


def _template_data(template: ProposalTemplate | None) -> dict:
    if template is None:
        return {}
    from .serializers import ContentSerializer

    s = ContentSerializer(data=template.content or {})
    if not s.is_valid():
        raise ValidationError({"template": "This template's content is invalid. Edit the template and try again."})
    data = dict(s.validated_data)
    active = set(TaxRate.objects.filter(pk__in=data.get("tax_rates", []), is_active=True).values_list("pk", flat=True))
    data["tax_rates"] = [t for t in data.get("tax_rates", []) if t in active]  # inactive taxes are dropped, not guessed
    return data


# ---------------------------------------------------------------------------
# Lifecycle
# ---------------------------------------------------------------------------


def create_proposal(lead: Lead, *, actor, request=None, template: ProposalTemplate | None = None, title: str = "") -> Proposal:
    if lead.archived_at:
        raise ValidationError({"lead": "Restore this lead from the archive first."})
    if template is not None and not template.is_active:
        raise ValidationError({"template": "This template is inactive."})
    cfg = ProposalSettings.load()
    data = _template_data(template)
    data.setdefault("payment_terms", cfg.default_payment_terms)
    data.setdefault("terms_and_conditions", cfg.default_terms_and_conditions)
    if not data.get("payment_terms"):
        data["payment_terms"] = cfg.default_payment_terms
    if not data.get("terms_and_conditions"):
        data["terms_and_conditions"] = cfg.default_terms_and_conditions
    title = (title or data.get("title") or lead.subject or f"Proposal for {lead.company_name or lead.contact_name}")[:200]
    data.update({
        "title": title, "client_name": lead.contact_name, "client_company": lead.company_name, "client_email": lead.email,
        "currency": data.get("currency") or cfg.default_currency,
        "valid_until": business_today() + timedelta(days=cfg.default_validity_days),
    })
    with transaction.atomic():
        proposal = Proposal.objects.create(lead=lead, title=title, created_by=actor)
        proposal.proposal_number = f"PRO-{business_today().year}-{proposal.pk:05d}"
        proposal.save(update_fields=["proposal_number"])
        version = ProposalVersion(proposal=proposal, version_number=1, currency=data["currency"], title=title, created_by=actor)
        version.proposal = proposal
        apply_content(version, data)
        proposal.current_version = version
        proposal.save(update_fields=["current_version"])
        ProposalStatusChange.objects.create(proposal=proposal, version=version, from_status="", to_status=P.DRAFT,
                                            reason=f"Created from template {template.name}." if template else "Created.", changed_by=actor)
        _lead_event(proposal, f"Proposal {proposal.proposal_number} created", title, actor=actor)
        crm.system_advance(lead, LeadStatus.PROPOSAL_PREP, from_statuses={LeadStatus.NEW, LeadStatus.CONTACTED, LeadStatus.QUALIFIED},
                           reason=f"Proposal {proposal.proposal_number} created.", request=request)
        record(request, AuditLog.Action.CREATE, RESOURCE, proposal, {"event": "created", "lead": lead.pk, "template": template.pk if template else None})
    return proposal


def save_draft(proposal: Proposal, payload: dict, *, actor, request=None) -> Proposal:
    s = VersionInputSerializer(data=payload)
    s.is_valid(raise_exception=True)
    with transaction.atomic():
        proposal = Proposal.objects.select_for_update().select_related("current_version").get(pk=proposal.pk)
        if not is_editable(proposal):
            raise ValidationError({"detail": "Only drafts can be edited. Move the proposal back to Draft, or create a revision if it was sent."})
        version = proposal.current_version
        before = version.total
        apply_content(version, dict(s.validated_data))
        record(request, AuditLog.Action.UPDATE, RESOURCE, proposal, {"event": "draft_saved", "version": version.version_number,
                                                                     "total": [str(before), str(version.total)]})
    return proposal


def transition(proposal: Proposal, to_status: str, *, actor, request=None, reason: str = "") -> Proposal:
    reason = (reason or "").strip()
    with transaction.atomic():
        proposal = Proposal.objects.select_for_update().select_related("current_version", "lead").get(pk=proposal.pk)
        if to_status not in MANUAL_TRANSITIONS.get(proposal.status, set()):
            raise ValidationError({"to_status": f"A {P(proposal.status).label.lower()} proposal cannot be moved to {P(to_status).label.lower() if to_status in P.values else to_status}."})
        if to_status in {P.INTERNAL_REVIEW, P.APPROVED}:
            problems = readiness(proposal.current_version)
            if problems:
                raise ValidationError({"detail": " ".join(problems)})
        if to_status == P.WITHDRAWN and not reason:
            raise ValidationError({"reason": "Explain why the proposal is withdrawn."})
        old = proposal.status
        _set_status(proposal, to_status, actor=actor, reason=reason)
        if to_status == P.WITHDRAWN:
            revoke_all(proposal, actor=actor, reason="Proposal withdrawn")
        verb = {P.INTERNAL_REVIEW: "submitted for internal review", P.APPROVED: "approved to send", P.DRAFT: "returned to draft", P.WITHDRAWN: "withdrawn"}[to_status]
        _lead_event(proposal, f"Proposal {_label(proposal)} {verb}", reason, actor=actor)
        action = AuditLog.Action.PUBLISH if to_status == P.APPROVED else AuditLog.Action.UPDATE
        record(request, action, RESOURCE, proposal, {"event": to_status.lower(), "status": [old, to_status], "reason": reason[:200]})
    return proposal


def revoke_all(proposal: Proposal, *, actor=None, reason: str = "") -> int:
    return ProposalAccessLink.objects.filter(version__proposal=proposal, revoked_at__isnull=True).update(
        revoked_at=timezone.now(), revoked_by=actor, revoke_reason=reason[:200])


def _issue_link(version: ProposalVersion, recipient: str, actor) -> tuple[ProposalAccessLink, str]:
    raw, digest = new_token()
    days = ProposalSettings.load().link_expiry_days
    link = ProposalAccessLink.objects.create(version=version, recipient_email=recipient.lower(), token_hash=digest,
                                             expires_at=timezone.now() + timedelta(days=days), created_by=actor)
    return link, raw


def _deliver(link: ProposalAccessLink, raw: str, message: str = "") -> dict:
    """Email the link. Returns the delivery state; the raw link is returned to
    staff only when it was not emailed, so they can pass it on themselves."""
    from apps.mailer import service as mailer

    from .pdf import fmt_money

    version = link.version
    url = proposal_link(raw)
    number = version.proposal.proposal_number
    filename = f"{number}-v{version.version_number}.pdf"
    # The PDF is attached only when it is small enough to email reliably; the secure link
    # (which also offers the download) is always in the message.
    attachments = []
    if ProposalSettings.load().attach_pdf and version.pdf_file:
        try:
            with version.pdf_file.open("rb") as fh:
                pdf_bytes = fh.read()
            if len(pdf_bytes) <= settings.EMAIL_MAX_ATTACHMENT_BYTES:
                attachments = [(filename, pdf_bytes, "application/pdf")]
        except OSError:
            logger.exception("Stored proposal PDF could not be read for link %s", link.pk)
    recurring = [i for i in version.line_items.all() if i.billing != "ONE_TIME" and not i.is_optional]
    ctx = {
        "client_name": version.client_name, "client_company": version.client_company, "title": version.title,
        "number": number, "version": version.version_number, "link": url, "message": message,
        "valid_until": version.valid_until, "link_expires_at": link.expires_at,
        "total": fmt_money(version.total, version.currency) if version.total else "", "has_recurring": bool(recurring),
        "attached": bool(attachments), "filename": filename,
        "preheader": f"Proposal {number} for {version.client_company or version.client_name}: {version.title}",
    }
    result = mailer.send(
        kind="proposal", to=link.recipient_email, subject=f"Proposal {number}: {version.title}", template="proposals/email/proposal",
        context=ctx, attachments=attachments, related=link, idempotency_key=f"proposal-link:{link.pk}:{link.send_count + 1}",
    )
    sent = result.accepted
    link.send_count += 1
    link.last_sent_at = timezone.now()
    link.delivery_status = LinkDelivery.EMAILED if sent else (LinkDelivery.FAILED if settings.EMAIL_ENABLED else LinkDelivery.MANUAL)
    link.save(update_fields=["send_count", "last_sent_at", "delivery_status"])
    out = {"delivery_status": link.delivery_status, "emailed": sent, "email_configured": settings.EMAIL_ENABLED,
           "attached_pdf": sent and bool(attachments)}
    if not sent:
        # Staff get the link to pass on themselves, and the reason the email did not go out.
        out["manual_link"] = url
        out["error"] = result.error
    return out


def send(proposal: Proposal, *, actor, request=None, recipient_email: str = "", message: str = "") -> dict:
    from .pdf import render_version

    with transaction.atomic():
        proposal = Proposal.objects.select_for_update().select_related("current_version", "lead").get(pk=proposal.pk)
        if proposal.status != P.APPROVED:
            raise ValidationError({"status": "Only proposals approved to send can be sent."})
        version = proposal.current_version
        problems = readiness(version)
        if problems:
            raise ValidationError({"detail": " ".join(problems)})
        recipient = (recipient_email or version.client_email).strip().lower()
        now = timezone.now()
        version.locked_at = version.sent_at = now
        version.save(update_fields=["locked_at", "sent_at", "updated_at"])
        pdf_bytes = render_version(version)
        version.pdf_file.save(f"{proposal.proposal_number}-v{version.version_number}.pdf", ContentFile(pdf_bytes), save=False)
        version.pdf_sha256 = hashlib.sha256(pdf_bytes).hexdigest()
        version.pdf_generated_at = now
        version.save(update_fields=["pdf_file", "pdf_sha256", "pdf_generated_at"])
        revoke_all(proposal, actor=actor, reason="Superseded by a new send")
        link, raw = _issue_link(version, recipient, actor)
        _set_status(proposal, P.SENT, actor=actor, reason=f"Sent to {recipient}.")
        _lead_event(proposal, f"Proposal {_label(proposal)} sent to {recipient}", actor=actor)
        crm.system_advance(proposal.lead, LeadStatus.PROPOSAL_SENT,
                           from_statuses={LeadStatus.NEW, LeadStatus.CONTACTED, LeadStatus.QUALIFIED, LeadStatus.PROPOSAL_PREP},
                           reason=f"Proposal {_label(proposal)} sent.", request=request)
        record(request, AuditLog.Action.PUBLISH, RESOURCE, proposal, {"event": "sent", "version": version.version_number,
                                                                      "recipient": recipient, "total": str(version.total), "pdf_sha256": version.pdf_sha256})
    delivery = _deliver(link, raw, message)  # after commit: the state is saved even if SMTP fails
    record(request, AuditLog.Action.UPDATE, "proposal-link", link, {"event": "delivered", "delivery": link.delivery_status})
    return {"link_id": link.pk, **delivery}


def rotate_link(link: ProposalAccessLink, *, actor, request=None, message: str = "") -> dict:
    """Resend with a fresh token: the old URL stops working immediately."""
    proposal = link.version.proposal
    with transaction.atomic():
        proposal = Proposal.objects.select_for_update().get(pk=proposal.pk)
        expire_if_due(proposal)
        if proposal.status not in CLIENT_OPEN or proposal.current_version_id != link.version_id:
            raise ValidationError({"detail": "Links can only be resent for the current sent version while it is open for a response."})
        if link.revoked_at is None:
            ProposalAccessLink.objects.filter(pk=link.pk).update(revoked_at=timezone.now(), revoked_by=actor, revoke_reason="Replaced by a new link")
        new, raw = _issue_link(link.version, link.recipient_email, actor)
        _lead_event(proposal, f"New proposal link issued for {_label(proposal)}", f"Sent to {link.recipient_email}.", actor=actor)
        record(request, AuditLog.Action.UPDATE, "proposal-link", new, {"event": "rotated", "replaces": link.pk})
    return {"link_id": new.pk, **_deliver(new, raw, message)}


def revoke_link(link: ProposalAccessLink, *, actor, request=None, reason: str = "") -> ProposalAccessLink:
    if link.revoked_at is not None:
        raise ValidationError({"detail": "This link is already revoked."})
    link.revoked_at, link.revoked_by, link.revoke_reason = timezone.now(), actor, (reason or "Revoked by staff")[:200]
    link.save(update_fields=["revoked_at", "revoked_by", "revoke_reason"])
    record(request, AuditLog.Action.UPDATE, "proposal-link", link, {"event": "revoked", "reason": link.revoke_reason})
    return link


def revise(proposal: Proposal, *, actor, reason: str, request=None) -> Proposal:
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError({"reason": "Explain what changes in this revision."})
    with transaction.atomic():
        proposal = Proposal.objects.select_for_update().select_related("current_version", "lead").get(pk=proposal.pk)
        if proposal.status not in REVISABLE:
            raise ValidationError({"status": "Only sent, viewed, rejected, expired or withdrawn proposals can be revised. Edit drafts directly."})
        old = proposal.current_version
        was_sent = old.sent_at is not None
        if not old.is_locked:
            old.locked_at = timezone.now()  # freeze history even if it was never sent
            old.save(update_fields=["locked_at", "updated_at"])
        content = version_content(old)
        content.update({"client_name": old.client_name, "client_company": old.client_company, "client_email": old.client_email})
        s = VersionInputSerializer(data={**content, "valid_until": None})
        s.is_valid(raise_exception=True)
        data = dict(s.validated_data)
        cfg = ProposalSettings.load()
        data["valid_until"] = business_today() + timedelta(days=cfg.default_validity_days)  # editable in the new draft
        new = ProposalVersion(proposal=proposal, version_number=old.version_number + 1, revision_reason=reason,
                              currency=old.currency, title=old.title, created_by=actor)
        apply_content(new, data, snapshot_from=old)
        revoke_all(proposal, actor=actor, reason="Proposal revised")
        proposal.current_version = new
        proposal.save(update_fields=["current_version", "updated_at"])
        _set_status(proposal, P.DRAFT, actor=actor, reason=f"Revision {new.version_number}: {reason}", version=new)
        _lead_event(proposal, f"Proposal {proposal.proposal_number} revised to version {new.version_number}", reason, actor=actor)
        if was_sent:
            crm.system_advance(proposal.lead, LeadStatus.NEGOTIATION, from_statuses={LeadStatus.PROPOSAL_SENT},
                               reason=f"Proposal {proposal.proposal_number} is being revised.", request=request)
        record(request, AuditLog.Action.UPDATE, RESOURCE, proposal, {"event": "revised", "version": [old.version_number, new.version_number], "reason": reason[:200]})
    return proposal


def delete_draft(proposal: Proposal, *, request=None) -> None:
    if proposal.versions.filter(locked_at__isnull=False).exists() or proposal.status != P.DRAFT:
        raise ValidationError({"detail": "Only drafts that were never sent can be deleted. Withdraw it instead."})
    with transaction.atomic():
        _lead_event(proposal, f"Draft proposal {proposal.proposal_number} deleted", proposal.title)
        record(request, AuditLog.Action.DELETE, RESOURCE, proposal, {"event": "deleted_draft"})
        Proposal.objects.filter(pk=proposal.pk).update(current_version=None)
        proposal.delete()


def save_as_template(proposal: Proposal, *, name: str, description: str, actor, request=None) -> ProposalTemplate:
    content = version_content(proposal.current_version)
    tpl = ProposalTemplate.objects.create(name=name, description=description, content=content, created_by=actor, updated_by=actor,
                                          service_type=proposal.lead.service_interest or "")
    record(request, AuditLog.Action.CREATE, "proposal-template", tpl, {"event": "saved_from_proposal", "proposal": proposal.pk})
    return tpl


def duplicate_template(tpl: ProposalTemplate, *, actor, request=None) -> ProposalTemplate:
    copy = ProposalTemplate.objects.create(name=f"{tpl.name} (copy)"[:120], description=tpl.description, service_type=tpl.service_type,
                                           content=tpl.content, is_active=False, created_by=actor, updated_by=actor)
    record(request, AuditLog.Action.CREATE, "proposal-template", copy, {"event": "duplicated", "from": tpl.pk})
    return copy


# ---------------------------------------------------------------------------
# Expiry
# ---------------------------------------------------------------------------


def expire_if_due(proposal: Proposal) -> bool:
    v = proposal.current_version
    if proposal.status in CLIENT_OPEN and v and v.valid_until and v.valid_until < business_today():
        with transaction.atomic():
            locked = Proposal.objects.select_for_update().get(pk=proposal.pk)
            if locked.status not in CLIENT_OPEN:
                return False
            _set_status(locked, P.EXPIRED, reason=f"Valid until {v.valid_until.isoformat()} has passed.", actor_label="System")
            _lead_event(locked, f"Proposal {_label(locked)} expired", f"Valid until {v.valid_until.isoformat()}.")
            record(None, AuditLog.Action.UPDATE, RESOURCE, locked, {"event": "expired", "valid_until": v.valid_until.isoformat()})
        proposal.status = P.EXPIRED
        return True
    return False


def expire_due() -> int:
    n = 0
    due = Proposal.objects.filter(status__in=CLIENT_OPEN, current_version__valid_until__lt=business_today()).select_related("current_version")
    for p in due:
        n += int(expire_if_due(p))
    return n


# ---------------------------------------------------------------------------
# Public (client link)
# ---------------------------------------------------------------------------

GENERIC_INVALID = "This proposal link is invalid, has expired or has been replaced. Please contact Tavqen Technology for a new link."


def find_link(raw: str) -> ProposalAccessLink:
    if not raw or len(raw) > 200:
        raise NotFound(GENERIC_INVALID)
    link = ProposalAccessLink.objects.select_related("version__proposal__lead", "version__proposal__current_version").filter(token_hash=hash_token(raw)).first()
    if link is None or not link.is_active:
        raise NotFound(GENERIC_INVALID)
    proposal = link.version.proposal
    if proposal.current_version_id != link.version_id or proposal.status in {P.WITHDRAWN, P.DRAFT, P.INTERNAL_REVIEW, P.APPROVED}:
        raise NotFound(GENERIC_INVALID)
    expire_if_due(proposal)
    return link


def public_state(link: ProposalAccessLink) -> dict:
    proposal, version = link.version.proposal, link.version
    response = getattr(version, "response", None)
    can_respond, reason = False, ""
    if response is not None:
        reason = "responded"
    elif proposal.status == P.EXPIRED or (version.valid_until and version.valid_until < business_today()):
        reason = "expired"
    elif proposal.status in CLIENT_OPEN:
        can_respond = True
    else:
        reason = proposal.status.lower()
    return {
        "status": proposal.status,
        "can_respond": can_respond,
        "reason": reason,
        "link_expires_at": link.expires_at,
        "response": None if response is None else {
            "decision": response.decision, "decision_label": response.get_decision_display(),
            "responder_name": response.responder_name, "created_at": response.created_at,
        },
    }


def record_view(link: ProposalAccessLink, request=None) -> None:
    now = timezone.now()
    first = link.first_viewed_at is None
    ProposalAccessLink.objects.filter(pk=link.pk).update(
        view_count=link.view_count + 1, last_viewed_at=now, **({"first_viewed_at": now} if first else {}))
    proposal = link.version.proposal
    if proposal.status == P.SENT:
        with transaction.atomic():
            locked = Proposal.objects.select_for_update().get(pk=proposal.pk)
            if locked.status == P.SENT:
                _set_status(locked, P.VIEWED, reason="Opened through the client link.", actor_label=f"Client link ({link.recipient_email})")
                _lead_event(locked, f"Proposal {_label(locked)} opened by the client")
                record(request, AuditLog.Action.UPDATE, RESOURCE, locked, {"event": "viewed", "link": link.pk}, email=link.recipient_email)


def _notify_staff(proposal: Proposal, subject: str, body: str) -> None:
    users = [u for u in (proposal.created_by, proposal.lead.assigned_to) if u]
    crm.email_staff(subject, body + f"\n\nOpen in the CMS: {crm.admin_url(f'/admin/crm/proposals/{proposal.pk}')}\n", users, include_team=True)


def respond(link: ProposalAccessLink, data: dict, request=None) -> ProposalResponse:
    decision = data["decision"]
    with transaction.atomic():
        proposal = Proposal.objects.select_for_update().select_related("current_version", "lead").get(pk=link.version.proposal_id)
        version = link.version
        link.refresh_from_db()
        if not link.is_active or proposal.current_version_id != version.pk:
            raise NotFound(GENERIC_INVALID)
        if ProposalResponse.objects.filter(version=version).exists():
            raise ValidationError({"detail": "A response to this proposal has already been recorded."})
        if proposal.status not in CLIENT_OPEN:
            raise ValidationError({"detail": "This proposal is no longer open for a response."})
        if version.valid_until and version.valid_until < business_today():
            raise ValidationError({"detail": "This proposal has expired. Please contact Tavqen Technology."})
        resp = ProposalResponse.objects.create(
            version=version, access_link=link, decision=decision, comment=data.get("comment", ""),
            responder_name=data["name"].strip(), responder_email=data["email"].strip().lower(),
            acknowledgement_text=ACK_TEXT if decision == ResponseDecision.ACCEPTED else "",
            acknowledged=bool(data.get("acknowledged")) if decision == ResponseDecision.ACCEPTED else False,
            ip_address=client_ip(request) if request else None,
            user_agent=(request.META.get("HTTP_USER_AGENT", "")[:300] if request else ""),
        )
        who = f"Client: {resp.responder_name} <{resp.responder_email}>"
        to = P.ACCEPTED if decision == ResponseDecision.ACCEPTED else P.REJECTED
        _set_status(proposal, to, reason=resp.comment[:2000], actor_label=who)
        verb = "accepted" if to == P.ACCEPTED else "rejected"
        mismatch = "" if resp.responder_email == link.recipient_email else f" (link was sent to {link.recipient_email})"
        _lead_event(proposal, f"Proposal {_label(proposal)} {verb} by {resp.responder_name}{mismatch}", resp.comment)
        if to == P.ACCEPTED:
            crm.system_advance(proposal.lead, LeadStatus.WON,
                               from_statuses={LeadStatus.PROPOSAL_PREP, LeadStatus.PROPOSAL_SENT, LeadStatus.NEGOTIATION},
                               reason=f"Proposal {_label(proposal)} accepted by the client. Confirm the engagement before onboarding.", request=request)
        record(request, AuditLog.Action.UPDATE, RESOURCE, proposal, {"event": verb, "version": version.version_number,
                                                                     "responder": resp.responder_email}, email=resp.responder_email)
        lines = [f"{resp.responder_name} <{resp.responder_email}> {verb} proposal {_label(proposal)} ({version.title}).",
                 f"Total: {version.currency} {version.total:,.2f}"]
        if mismatch:
            lines.append(f"Note: the link was sent to {link.recipient_email}.")
        if resp.comment:
            lines.append(f"\nComment:\n{resp.comment}")
        if to == P.ACCEPTED:
            lines.append("\nNext steps are manual: confirm the engagement, then create or approve the client organization and send "
                         "an invitation in Client Management. Nothing was created automatically.")
        _notify_staff(proposal, f"Proposal {verb}: {_label(proposal)} - {proposal.lead.contact_name}", "\n".join(lines))
    return resp


def add_comment(link: ProposalAccessLink, data: dict, request=None) -> ProposalComment:
    proposal = link.version.proposal
    if proposal.current_version_id != link.version_id:
        raise NotFound(GENERIC_INVALID)
    with transaction.atomic():
        c = ProposalComment.objects.create(version=link.version, access_link=link, name=data["name"].strip(),
                                           email=data["email"].strip().lower(), message=data["message"],
                                           ip_address=client_ip(request) if request else None)
        _lead_event(proposal, f"Client comment on proposal {_label(proposal)} from {c.name}", c.message)
        record(request, AuditLog.Action.CREATE, "proposal-comment", c, {"event": "client_comment", "proposal": proposal.pk}, email=c.email)
        _notify_staff(proposal, f"Client comment: {_label(proposal)} - {proposal.lead.contact_name}",
                      f"{c.name} <{c.email}> commented on proposal {_label(proposal)}:\n\n{c.message}")
    return c
