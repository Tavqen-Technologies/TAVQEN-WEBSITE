"""Provider presets for outgoing email (no Django imports: used while settings load)."""

from __future__ import annotations

import re
from email.utils import parseaddr


class EmailConfigError(ValueError):
    pass


GMAIL_HOST = "smtp.gmail.com"
# A free Gmail account may send to about 500 recipients per rolling 24 hours, and Google
# suspends sending for up to a day when that is exceeded. Stay well below it by default.
GMAIL_DEFAULT_DAILY_LIMIT = 300


def gmail_settings(user: str, app_password: str, from_email: str) -> dict:
    """Django SMTP settings for sending through a Gmail mailbox.

    Authentication is the mailbox's own address plus a Google *app password* (a 16-character
    password created for this one application; the account must have 2-Step Verification).
    The account's normal password is never used and must not be stored.

    The From address must be the mailbox itself. Gmail rewrites any other From address to the
    authenticated account, and a different address would be an attempt to impersonate another
    sender - so it is refused here rather than silently changed in transit.
    """
    user = (user or "").strip().lower()
    password = re.sub(r"\s+", "", app_password or "")  # Google displays it as four groups of four
    if not re.fullmatch(r"[^@\s]+@(gmail|googlemail)\.com", user):
        raise EmailConfigError("EMAIL_PROVIDER=gmail needs EMAIL_HOST_USER set to the full Gmail address.")
    if not re.fullmatch(r"[a-z]{16}", password):
        raise EmailConfigError(
            "EMAIL_PROVIDER=gmail needs EMAIL_HOST_PASSWORD set to a 16-letter Google app password "
            "(Google Account > Security > 2-Step Verification > App passwords), not the account password."
        )
    if parseaddr(from_email or "")[1].strip().lower() != user:
        raise EmailConfigError(f"With EMAIL_PROVIDER=gmail the address in DEFAULT_FROM_EMAIL must be {user}.")
    return {
        "EMAIL_HOST": GMAIL_HOST,
        "EMAIL_PORT": 587,
        "EMAIL_USE_TLS": True,  # STARTTLS; the certificate is verified by Python's default SSL context
        "EMAIL_USE_SSL": False,
        "EMAIL_HOST_USER": user,
        "EMAIL_HOST_PASSWORD": password,
    }
