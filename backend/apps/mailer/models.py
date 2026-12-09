"""
Outbound (transactional) email: one row per recipient per message.

Status meanings - a successful API call is NOT proof of delivery:

* ``queued``     row created, the provider has not been called yet
* ``accepted``   the provider accepted the message for delivery (nothing more is known)
* ``delivered``  the recipient's mail server accepted it (SES "Delivery" event)
* ``bounced``    the recipient's mail server refused it (SES "Bounce" event)
* ``complained`` the recipient marked it as spam (SES "Complaint" event)
* ``rejected``   the provider refused to send it (unverified sender/recipient, sandbox,
                 invalid address, virus, account paused ...)
* ``failed``     the provider could not be reached or returned an unexpected error
* ``suppressed`` not sent: the address is on our suppression list
* ``skipped``    not sent: email is not configured on this installation

``delivered`` / ``bounced`` / ``complained`` only ever come from provider events
(apps.mailer.events). Without the event webhook a message stays ``accepted``.

Message bodies are deliberately not stored: they contain single-use links
(password resets, proposal and invitation tokens) that are only kept hashed.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import Q


class EmailStatus(models.TextChoices):
    QUEUED = "queued", "Queued"
    ACCEPTED = "accepted", "Accepted by the mail provider"
    DELIVERED = "delivered", "Delivered"
    BOUNCED = "bounced", "Bounced"
    COMPLAINED = "complained", "Marked as spam"
    REJECTED = "rejected", "Rejected by the mail provider"
    FAILED = "failed", "Failed"
    SUPPRESSED = "suppressed", "Not sent - address suppressed"
    SKIPPED = "skipped", "Not sent - email not configured"


# Statuses that mean "the message is on its way or arrived": never send the same
# idempotency key again while a row is in one of these.
SENT_STATUSES = frozenset({EmailStatus.QUEUED, EmailStatus.ACCEPTED, EmailStatus.DELIVERED, EmailStatus.COMPLAINED, EmailStatus.BOUNCED})
PROBLEM_STATUSES = frozenset({EmailStatus.BOUNCED, EmailStatus.COMPLAINED, EmailStatus.REJECTED, EmailStatus.FAILED, EmailStatus.SUPPRESSED})


class OutboundEmail(models.Model):
    kind = models.CharField(max_length=40, db_index=True, help_text="Workflow, e.g. inquiry_confirmation, proposal.")
    to_email = models.EmailField(db_index=True)
    from_email = models.CharField(max_length=255)
    reply_to = models.CharField(max_length=255, blank=True)
    subject = models.CharField(max_length=255)
    status = models.CharField(max_length=12, choices=EmailStatus.choices, default=EmailStatus.QUEUED, db_index=True)
    provider = models.CharField(max_length=20, blank=True)
    provider_message_id = models.CharField(max_length=200, blank=True, db_index=True)
    # Same key = same logical message: it is sent at most once (retried only after a failure).
    idempotency_key = models.CharField(max_length=160, null=True, blank=True, unique=True)
    correlation_id = models.CharField(max_length=64, blank=True, db_index=True, help_text="Request ID that triggered the send.")
    related_type = models.CharField(max_length=60, blank=True)
    related_id = models.CharField(max_length=64, blank=True)
    has_attachment = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)
    error = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    last_event_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["related_type", "related_id"])]
        constraints = [models.CheckConstraint(condition=Q(status__in=EmailStatus.values), name="mailer_valid_status")]

    def __str__(self) -> str:
        return f"{self.kind} to {self.to_email} ({self.status})"


class EmailEvent(models.Model):
    """A delivery event reported by the provider (append-only)."""

    email = models.ForeignKey(OutboundEmail, null=True, blank=True, on_delete=models.SET_NULL, related_name="events")
    event_type = models.CharField(max_length=30, db_index=True)
    recipient = models.EmailField(blank=True)
    provider_message_id = models.CharField(max_length=200, blank=True)
    # The provider's own id for this notification: the same event is stored once.
    provider_event_id = models.CharField(max_length=200, unique=True)
    detail = models.JSONField(default=dict, blank=True)
    occurred_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class EmailSuppression(models.Model):
    """Addresses we must not email again (hard bounce, spam complaint, or added by staff)."""

    class Reason(models.TextChoices):
        HARD_BOUNCE = "hard_bounce", "Hard bounce"
        COMPLAINT = "complaint", "Spam complaint"
        MANUAL = "manual", "Added by staff"

    email = models.EmailField(unique=True, help_text="Stored in lower case.")
    reason = models.CharField(max_length=12, choices=Reason.choices)
    note = models.CharField(max_length=300, blank=True)
    source = models.ForeignKey(OutboundEmail, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return f"{self.email} ({self.reason})"
