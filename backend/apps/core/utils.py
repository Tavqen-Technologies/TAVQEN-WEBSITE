from __future__ import annotations

import logging

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def client_ip(request) -> str | None:
    # Behind nginx, X-Real-IP is set by our own proxy config (see deploy/nginx).
    ip = request.META.get("HTTP_X_REAL_IP") or request.META.get("REMOTE_ADDR")
    return (ip or "")[:45] or None


def notify(subject: str, body: str, recipients: list[str]) -> bool:
    """Send an email if SMTP is configured. Never raises."""
    recipients = [r for r in recipients if r]
    if not recipients or not settings.EMAIL_ENABLED:
        return False
    try:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, recipients, fail_silently=False)
        return True
    except Exception:  # pragma: no cover - network failures
        logger.exception("Email notification failed: %s", subject)
        return False
