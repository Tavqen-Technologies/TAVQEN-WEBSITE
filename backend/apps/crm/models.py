"""
Lead management (CRM) data model.

A ``Lead`` is the working sales record. When it comes from the website it is
linked one-to-one to the original ``ProjectInquiry``, which is never modified:
the inquiry stays the record of exactly what the visitor submitted, while the
lead's copied fields may be corrected by staff. Leads can also be created
manually (``inquiry`` is null).

History tables (status changes, assignments) are append-only: rows can be
created but never edited or deleted individually.

Everything here is internal. No public, inquiry or Client Portal endpoint
serializes these models. Marking a lead Won never creates a client account,
organization or invitation (see docs/CLIENT_PORTAL.md: onboarding is manual).

Tavqen TIMS is intentionally not referenced anywhere in this module.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.core.models import TimeStampedModel
from apps.inquiries.models import ProjectInquiry

USER = settings.AUTH_USER_MODEL

LEAD_NUMBER_PREFIX = "LEAD-"


def format_lead_number(pk: int) -> str:
    return f"{LEAD_NUMBER_PREFIX}{pk:05d}"


class LeadStatus(models.TextChoices):
    NEW = "NEW", "New"
    CONTACTED = "CONTACTED", "Contacted"
    QUALIFIED = "QUALIFIED", "Qualified"
    PROPOSAL_PREP = "PROPOSAL_PREP", "Proposal in preparation"
    PROPOSAL_SENT = "PROPOSAL_SENT", "Proposal sent"
    NEGOTIATION = "NEGOTIATION", "Negotiation"
    WON = "WON", "Won"
    LOST = "LOST", "Lost"


class LeadSource(models.TextChoices):
    WEBSITE_CONTACT_FORM = "WEBSITE_CONTACT_FORM", "Website contact form"
    PRODUCT_INQUIRY = "PRODUCT_INQUIRY", "Product inquiry"
    SERVICE_INQUIRY = "SERVICE_INQUIRY", "Service inquiry"
    REFERRAL = "REFERRAL", "Referral"
    DIRECT_CONTACT = "DIRECT_CONTACT", "Direct contact"
    MANUAL = "MANUAL", "Manually created"


class LeadPriority(models.TextChoices):
    LOW = "LOW", "Low"
    NORMAL = "NORMAL", "Normal"
    HIGH = "HIGH", "High"
    URGENT = "URGENT", "Urgent"


class Lead(TimeStampedModel):
    # Assigned from the primary key right after insert (see save()), so it is
    # unique without a race-prone "count + 1". Null only for that instant.
    lead_number = models.CharField(max_length=20, unique=True, null=True, blank=True, editable=False)
    inquiry = models.OneToOneField(
        ProjectInquiry, null=True, blank=True, on_delete=models.SET_NULL, related_name="lead",
        help_text="Original website submission. Kept unchanged; the lead keeps its own copy of the details.",
    )

    contact_name = models.CharField(max_length=160)
    email = models.EmailField(db_index=True)
    phone = models.CharField(max_length=40, blank=True)
    company_name = models.CharField(max_length=160, blank=True)
    website = models.URLField(blank=True)
    subject = models.CharField(max_length=200, blank=True)
    service_interest = models.CharField(max_length=10, choices=ProjectInquiry.ProjectType.choices, blank=True)
    description = models.TextField(blank=True)
    budget_range = models.CharField(max_length=60, blank=True)
    timeline = models.CharField(max_length=60, blank=True)

    source = models.CharField(max_length=24, choices=LeadSource.choices, db_index=True)
    status = models.CharField(max_length=16, choices=LeadStatus.choices, default=LeadStatus.NEW, db_index=True)
    priority = models.CharField(max_length=8, choices=LeadPriority.choices, default=LeadPriority.NORMAL, db_index=True)

    assigned_to = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="assigned_leads")
    # Association only. Organizations are created and approved through Client Management.
    organization = models.ForeignKey(
        "client_portal.ClientOrganization", null=True, blank=True, on_delete=models.PROTECT, related_name="leads"
    )

    last_contacted_at = models.DateTimeField(null=True, blank=True)
    next_follow_up_at = models.DateTimeField(null=True, blank=True, db_index=True)
    won_at = models.DateTimeField(null=True, blank=True)
    lost_at = models.DateTimeField(null=True, blank=True)
    outcome_reason = models.TextField(blank=True)
    # Most recent timeline entry (any activity, including system events).
    last_activity_at = models.DateTimeField(null=True, blank=True, db_index=True)
    # Leads are archived, never hard-deleted: history and audit stay intact.
    archived_at = models.DateTimeField(null=True, blank=True, db_index=True)
    archived_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["status", "created_at"]),
            models.Index(fields=["assigned_to", "status"]),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(status__in=LeadStatus.values), name="crm_lead_valid_status"),
            models.CheckConstraint(condition=Q(source__in=LeadSource.values), name="crm_lead_valid_source"),
            models.CheckConstraint(condition=Q(priority__in=LeadPriority.values), name="crm_lead_valid_priority"),
        ]

    def __str__(self) -> str:
        return f"{self.lead_number or 'LEAD-?'} {self.contact_name}"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.lead_number:
            self.lead_number = format_lead_number(self.pk)
            Lead.objects.filter(pk=self.pk).update(lead_number=self.lead_number)


class AppendOnlyModel(models.Model):
    """Rows may be created but never changed or deleted one by one."""

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError(f"{type(self).__name__} is append-only and cannot be modified.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError(f"{type(self).__name__} is append-only and cannot be deleted.")


class LeadStatusChange(AppendOnlyModel):
    lead = models.ForeignKey(Lead, on_delete=models.CASCADE, related_name="status_changes")
    from_status = models.CharField(max_length=16, choices=LeadStatus.choices, blank=True, help_text="Blank for the initial status.")
    to_status = models.CharField(max_length=16, choices=LeadStatus.choices)
    reason = models.TextField(blank=True)
    changed_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["lead", "created_at"])]

    def __str__(self) -> str:
        return f"{self.lead_id}: {self.from_status or '—'} → {self.to_status}"


class LeadAssignment(AppendOnlyModel):
    lead = models.ForeignKey(Lead, on_delete=models.CASCADE, related_name="assignments")
    from_user = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    to_user = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", help_text="Null when unassigned.")
    assigned_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["lead", "created_at"])]


class LeadActivity(models.Model):
    """Internal timeline entry. Never exposed outside the CRM staff API."""

    class Kind(models.TextChoices):
        NOTE = "NOTE", "Note"
        CALL = "CALL", "Call"
        MEETING = "MEETING", "Meeting"
        EMAIL = "EMAIL", "Email"
        SYSTEM = "SYSTEM", "System"

    lead = models.ForeignKey(Lead, on_delete=models.CASCADE, related_name="activities")
    kind = models.CharField(max_length=8, choices=Kind.choices, default=Kind.NOTE, db_index=True)
    summary = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    occurred_at = models.DateTimeField(default=timezone.now)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-occurred_at", "-id"]
        verbose_name_plural = "lead activities"
        indexes = [models.Index(fields=["lead", "occurred_at"])]
        constraints = [models.CheckConstraint(condition=Q(kind__in=["NOTE", "CALL", "MEETING", "EMAIL", "SYSTEM"]), name="crm_activity_valid_kind")]

    def __str__(self) -> str:
        return f"{self.get_kind_display()}: {self.summary}"


class FollowUp(models.Model):
    """A scheduled next step for a lead. "Overdue", "today" and "upcoming" are
    derived from ``due_at`` in the CRM business time zone, never stored."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    lead = models.ForeignKey(Lead, on_delete=models.CASCADE, related_name="follow_ups")
    due_at = models.DateTimeField(db_index=True)
    description = models.TextField()
    assigned_to = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="crm_follow_ups")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    outcome = models.TextField(blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Set once a due reminder email was sent, so it is never sent twice.
    reminder_sent_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["due_at", "id"]
        indexes = [
            models.Index(fields=["status", "due_at"]),
            models.Index(fields=["assigned_to", "status", "due_at"]),
        ]
        constraints = [models.CheckConstraint(condition=Q(status__in=["PENDING", "COMPLETED", "CANCELLED"]), name="crm_followup_valid_status")]

    def __str__(self) -> str:
        return f"{self.lead_id} @ {self.due_at:%Y-%m-%d %H:%M}"
