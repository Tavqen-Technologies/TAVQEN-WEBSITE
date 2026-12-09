"""The single place application email is sent from.

    from apps.mailer import service as mailer
    mailer.send(kind="inquiry_confirmation", to=inquiry.email, subject="...",
                template="mailer/inquiry_received", context={...},
                idempotency_key=f"inquiry-confirmation:{inquiry.pk}", related=inquiry)

* One message (and one ``OutboundEmail`` row) per recipient, so delivery,
  bounces and complaints are tracked per address.
* Never raises: every outcome is recorded on the row and returned.
* ``idempotency_key`` makes a logical message send at most once; it is tried
  again only if the earlier attempt was rejected, failed or skipped.
* Suppressed addresses (hard bounce / spam complaint) are not emailed again.
* Bodies are not stored (they carry single-use links).

Transactional email only. Marketing email needs consent and unsubscribe
handling and must not be sent through this module.
"""

from __future__ import annotations

import hashlib
import logging
import re
import smtplib
from dataclasses import dataclass, field
from datetime import date, timedelta

from django.conf import settings
from django.core.mail import EmailMultiAlternatives, get_connection
from django.db import IntegrityError, transaction
from django.template.loader import render_to_string
from django.utils import timezone

from .backends import MailRejected, MailUnavailable
from .context import current_request_id
from .models import SENT_STATUSES, EmailStatus, EmailSuppression, OutboundEmail

logger = logging.getLogger(__name__)

Attachment = tuple[str, bytes, str]  # (filename, content, mime type)


@dataclass
class SendResult:
    emails: list[OutboundEmail] = field(default_factory=list)

    @property
    def accepted(self) -> bool:
        """True when the provider accepted the message for at least one recipient
        (now or on an earlier attempt with the same idempotency key)."""
        return any(e.status in {EmailStatus.ACCEPTED, EmailStatus.DELIVERED} for e in self.emails)

    @property
    def status(self) -> str:
        return self.emails[0].status if self.emails else EmailStatus.SKIPPED

    @property
    def error(self) -> str:
        return next((e.error for e in self.emails if e.error), "")

    def __bool__(self) -> bool:
        return self.accepted


def normalize(address: str) -> str:
    return (address or "").strip().lower()


def is_suppressed(address: str) -> bool:
    return EmailSuppression.objects.filter(email=normalize(address)).exists()


def base_context() -> dict:
    from apps.cms.models import SiteSettings

    site = SiteSettings.load()
    return {
        "site_name": site.site_name or "Tavqen Technology",
        "site_url": settings.SITE_URL,
        "site_host": re.sub(r"^https?://", "", settings.SITE_URL),
        "contact_email": site.contact_email,
        "contact_phone": site.phone,
        "contact_address": site.address,
        "year": date.today().year,
    }


def _clean_subject(subject: str) -> str:
    return re.sub(r"\s+", " ", subject or "").strip()[:200]


def _key(idempotency_key: str | None, recipient: str) -> str | None:
    if not idempotency_key:
        return None
    key = f"{idempotency_key}:{recipient}"
    if len(key) > 160:
        key = f"{idempotency_key[:90]}:{hashlib.sha256(key.encode()).hexdigest()}"
    return key


def _related(related) -> tuple[str, str]:
    if related is None:
        return "", ""
    if isinstance(related, tuple):
        return str(related[0])[:60], str(related[1])[:64]
    return related._meta.label_lower[:60], str(related.pk)[:64]


def _claim(*, key, kind, recipient, sender, reply_to, subject, related, has_attachment) -> tuple[OutboundEmail, bool]:
    """Create the log row, or return the existing one for this idempotency key.
    The second value is False when the message must not be sent again."""
    rtype, rid = _related(related)
    values = dict(kind=kind[:40], to_email=recipient, from_email=sender[:255], reply_to=(reply_to or "")[:255], subject=subject,
                  provider=settings.EMAIL_PROVIDER[:20], correlation_id=current_request_id()[:64], related_type=rtype, related_id=rid,
                  has_attachment=has_attachment)
    if key is None:
        return OutboundEmail.objects.create(**values), True
    try:
        with transaction.atomic():
            return OutboundEmail.objects.create(idempotency_key=key, **values), True
    except IntegrityError:
        existing = OutboundEmail.objects.get(idempotency_key=key)
        if existing.status in SENT_STATUSES:
            return existing, False
        # An earlier attempt did not go out: retry on the same row (unique conditional claim).
        claimed = OutboundEmail.objects.filter(pk=existing.pk, status=existing.status).update(status=EmailStatus.QUEUED, error="")
        existing.refresh_from_db()
        return existing, claimed == 1


def _finish(email: OutboundEmail, status: str, *, error: str = "", message_id: str = "") -> OutboundEmail:
    email.status, email.error = status, error[:500]
    fields = ["status", "error"]
    if status == EmailStatus.ACCEPTED:
        email.accepted_at, email.provider_message_id = timezone.now(), message_id[:200]
        fields += ["accepted_at", "provider_message_id"]
    email.save(update_fields=fields)
    return email


def send(*, kind: str, to, subject: str, template: str = "mailer/plain", context: dict | None = None, reply_to: str | None = None,
         attachments: list[Attachment] | None = None, idempotency_key: str | None = None, related=None,
         from_email: str | None = None) -> SendResult:
    """Send one templated email to each address in ``to``. Never raises.

    ``template`` is a template path without extension; ``<template>.txt`` and
    ``<template>.html`` are both rendered (plain-text alternative is mandatory).
    """
    recipients = list(dict.fromkeys(a for a in (normalize(x) for x in ([to] if isinstance(to, str) else (to or []))) if a))
    result = SendResult()
    if not recipients:
        return result
    subject = _clean_subject(subject)
    sender = from_email or settings.DEFAULT_FROM_EMAIL
    attachments = attachments or []
    ctx = {**base_context(), "subject": subject, **(context or {})}
    if reply_to is None:
        reply_to = settings.EMAIL_REPLY_TO or ctx["contact_email"] or ""

    text = html = render_error = ""
    try:
        text = render_to_string(f"{template}.txt", ctx)
        html = render_to_string(f"{template}.html", ctx)
    except Exception:  # a broken template must never break the business action
        logger.exception("Email template %s failed to render (kind=%s)", template, kind)
        render_error = "The email template could not be rendered."
    too_large = sum(len(a[1]) for a in attachments) > settings.EMAIL_MAX_ATTACHMENT_BYTES

    limit = getattr(settings, "EMAIL_DAILY_LIMIT", 0)
    sent_today = OutboundEmail.objects.filter(accepted_at__gte=timezone.now() - timedelta(hours=24)).count() if limit and settings.EMAIL_ENABLED else 0
    connection = None
    for recipient in recipients:
        email, should_send = _claim(key=_key(idempotency_key, recipient), kind=kind, recipient=recipient, sender=sender,
                                    reply_to=reply_to, subject=subject, related=related, has_attachment=bool(attachments))
        result.emails.append(email)
        if not should_send:
            logger.info("Email %s to %s not sent again (idempotency key already %s)", kind, recipient, email.status)
            continue
        if not settings.EMAIL_ENABLED:
            _finish(email, EmailStatus.SKIPPED, error="Email is not configured.")
            continue
        if render_error or too_large:
            _finish(email, EmailStatus.FAILED, error=render_error or "The attachment is too large to email.")
            continue
        if is_suppressed(recipient):
            _finish(email, EmailStatus.SUPPRESSED, error="This address bounced or reported spam earlier and is on the suppression list.")
            logger.warning("Email %s not sent: recipient is suppressed (email id %s)", kind, email.pk)
            continue
        if limit and sent_today >= limit:
            _finish(email, EmailStatus.FAILED, error=f"Daily sending limit reached ({limit} in 24 hours). Not sent; try again later.")
            logger.error("Email %s not sent: daily limit of %s reached (email id %s)", kind, limit, email.pk)
            continue
        OutboundEmail.objects.filter(pk=email.pk).update(attempts=email.attempts + 1)
        try:
            connection = connection or get_connection()
            message = EmailMultiAlternatives(subject, text, sender, [recipient], reply_to=[reply_to] if reply_to else None,
                                             connection=connection, headers={"X-Tavqen-Email-Id": str(email.pk), "Auto-Submitted": "auto-generated"})
            message.attach_alternative(html, "text/html")
            for name, content, mime in attachments:
                message.attach(name, content, mime)
            message.tavqen_kind = kind
            message.send(fail_silently=False)
        except (MailRejected, smtplib.SMTPRecipientsRefused, smtplib.SMTPSenderRefused, smtplib.SMTPDataError) as exc:
            _finish(email, EmailStatus.REJECTED, error=str(exc) or exc.__class__.__name__)
            logger.warning("Email %s rejected by the provider (email id %s): %s", kind, email.pk, exc.__class__.__name__)
        except MailUnavailable as exc:
            _finish(email, EmailStatus.FAILED, error=f"Mail provider unavailable: {exc}")
            logger.error("Email %s failed, provider unavailable (email id %s)", kind, email.pk)
        except Exception as exc:  # network / configuration problems
            _finish(email, EmailStatus.FAILED, error=exc.__class__.__name__)
            logger.exception("Email %s failed (email id %s)", kind, email.pk)
        else:
            sent_today += 1
            _finish(email, EmailStatus.ACCEPTED, message_id=getattr(message, "provider_message_id", "") or "")
    return result


def latest_for(related) -> OutboundEmail | None:
    """The most recent email logged for an object (for showing delivery state next to it)."""
    rtype, rid = _related(related)
    return OutboundEmail.objects.filter(related_type=rtype, related_id=rid).order_by("-created_at", "-id").first()
