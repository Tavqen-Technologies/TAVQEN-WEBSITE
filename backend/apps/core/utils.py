from __future__ import annotations

import logging

from django.conf import settings

logger = logging.getLogger(__name__)


def client_ip(request) -> str | None:
    # Behind nginx, X-Real-IP is set by our own proxy config (see deploy/nginx).
    ip = request.META.get("HTTP_X_REAL_IP") or request.META.get("REMOTE_ADDR")
    return (ip or "")[:45] or None


def notify(subject: str, body: str, recipients: list[str], *, kind: str = "notification", idempotency_key: str | None = None,
           related=None, reply_to: str | None = None, cta_url: str = "", cta_label: str = "") -> bool:
    """Send a plain branded notification through the mail service (apps.mailer).

    Returns True when the mail provider accepted it for at least one recipient -
    which is not proof of delivery. Never raises; every attempt is logged in the
    email delivery log.
    """
    from apps.mailer import service as mailer

    recipients = [r for r in recipients if r]
    if not recipients:
        return False
    result = mailer.send(kind=kind, to=recipients, subject=subject, template="mailer/plain",
                         context={"body": body, "label": "Team notification" if kind != "notification" else "Notification",
                                  "cta_url": cta_url, "cta_label": cta_label},
                         idempotency_key=idempotency_key, related=related, reply_to=reply_to)
    return result.accepted
