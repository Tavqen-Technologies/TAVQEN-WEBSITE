"""Apply provider delivery events (SES via SNS) to the email log.

Only these events may set ``delivered``, ``bounced`` or ``complained``.
Each provider notification is stored once (``provider_event_id``), so SNS
redeliveries are harmless.
"""

from __future__ import annotations

import logging
from datetime import datetime

from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from .models import EmailEvent, EmailStatus, EmailSuppression, OutboundEmail
from .service import normalize

logger = logging.getLogger(__name__)

IGNORED = {"send", "open", "click", "subscription"}


def _when(value) -> datetime | None:
    parsed = parse_datetime(value) if isinstance(value, str) else None
    return parsed if parsed and timezone.is_aware(parsed) else None


def suppress(address: str, reason: str, *, source: OutboundEmail | None = None, note: str = "", user=None) -> None:
    address = normalize(address)
    if address:
        EmailSuppression.objects.get_or_create(email=address, defaults={"reason": reason, "source": source, "note": note[:300], "created_by": user})


def handle_ses_event(payload: dict, event_id: str) -> str:
    """``payload`` is the SES event JSON (event publishing or identity notifications).
    Returns what happened: applied | duplicate | ignored | unmatched."""
    kind = str(payload.get("eventType") or payload.get("notificationType") or "").lower()
    mail = payload.get("mail") or {}
    message_id = str(mail.get("messageId") or "")[:200]
    if not kind or not message_id:
        return "ignored"
    if kind in IGNORED:
        return "ignored"

    recipients: list[str] = []
    detail: dict = {}
    status = None
    when = None
    if kind == "delivery":
        d = payload.get("delivery") or {}
        recipients, when, status = list(d.get("recipients") or []), _when(d.get("timestamp")), EmailStatus.DELIVERED
        detail = {"smtp_response": str(d.get("smtpResponse", ""))[:200]}
    elif kind == "bounce":
        b = payload.get("bounce") or {}
        recipients = [r.get("emailAddress", "") for r in b.get("bouncedRecipients") or []]
        when, status = _when(b.get("timestamp")), EmailStatus.BOUNCED
        detail = {"bounce_type": b.get("bounceType", ""), "bounce_sub_type": b.get("bounceSubType", ""),
                  "diagnostic": "; ".join(str(r.get("diagnosticCode", ""))[:200] for r in b.get("bouncedRecipients") or [])[:400]}
    elif kind == "complaint":
        c = payload.get("complaint") or {}
        recipients = [r.get("emailAddress", "") for r in c.get("complainedRecipients") or []]
        when, status = _when(c.get("timestamp")), EmailStatus.COMPLAINED
        detail = {"feedback_type": c.get("complaintFeedbackType", "")}
    elif kind == "reject":
        status, detail = EmailStatus.REJECTED, {"reason": str((payload.get("reject") or {}).get("reason", ""))[:200]}
    elif kind in {"rendering failure", "renderingfailure"}:
        status, detail = EmailStatus.FAILED, {"reason": str((payload.get("failure") or {}).get("errorMessage", ""))[:200]}
    elif kind == "deliverydelay":
        d = payload.get("deliveryDelay") or {}
        detail = {"delay_type": d.get("delayType", "")}  # informational: status stays "accepted"
    else:
        return "ignored"

    email = OutboundEmail.objects.filter(provider_message_id=message_id).first()
    recipient = normalize(recipients[0]) if recipients else (email.to_email if email else "")
    try:
        with transaction.atomic():
            EmailEvent.objects.create(email=email, event_type=kind[:30], recipient=recipient, provider_message_id=message_id,
                                      provider_event_id=event_id[:200], detail=detail, occurred_at=when)
    except IntegrityError:
        return "duplicate"
    if email is None:
        logger.warning("SES %s event for an unknown message id", kind)
        return "unmatched"

    now = timezone.now()
    update: dict = {"last_event_at": when or now}
    current = email.status
    if status == EmailStatus.DELIVERED and current in {EmailStatus.QUEUED, EmailStatus.ACCEPTED}:
        update.update(status=status, delivered_at=when or now)
    elif status == EmailStatus.BOUNCED and current != EmailStatus.COMPLAINED:
        update.update(status=status, error=f"{detail.get('bounce_type', '')} bounce: {detail.get('diagnostic', '')}"[:500])
    elif status == EmailStatus.COMPLAINED:
        update.update(status=status, error="The recipient marked this email as spam.")
    elif status in {EmailStatus.REJECTED, EmailStatus.FAILED} and current in {EmailStatus.QUEUED, EmailStatus.ACCEPTED}:
        update.update(status=status, error=str(detail.get("reason", ""))[:500])
    OutboundEmail.objects.filter(pk=email.pk).update(**update)

    # Never email these addresses again: permanent bounces and spam complaints.
    if status == EmailStatus.BOUNCED and str(detail.get("bounce_type", "")).lower() == "permanent":
        for address in recipients or [email.to_email]:
            suppress(address, EmailSuppression.Reason.HARD_BOUNCE, source=email, note=detail.get("diagnostic", ""))
    elif status == EmailStatus.COMPLAINED:
        for address in recipients or [email.to_email]:
            suppress(address, EmailSuppression.Reason.COMPLAINT, source=email)
    if status in {EmailStatus.BOUNCED, EmailStatus.COMPLAINED}:
        logger.warning("Email id %s (%s) %s", email.pk, email.kind, status)
    return "applied"
