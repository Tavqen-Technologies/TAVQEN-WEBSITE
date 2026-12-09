"""
Proposals & quotations.

A ``Proposal`` belongs to a CRM ``Lead`` and holds one or more numbered
``ProposalVersion`` rows. All client-facing content, pricing and the PDF live
on the version; internal notes live only on the proposal and are never
serialized for clients.

Immutability: when a version is sent its ``locked_at`` is set and nothing on it
(or its line items, taxes, schedule, PDF) may change again. Changes after
sending always create a new version; previous versions are kept for audit.

Money is ``Decimal`` everywhere and every total is computed on the server
(apps.proposals.pricing). Client access goes through ``ProposalAccessLink``:
only a SHA-256 of the random token is stored, and a link is bound to exactly
one version. Accepting online is a recorded business response, not a digital
signature.

Accepting never creates client accounts, organizations, invitations or
projects: onboarding stays manual in Client Management.
"""

from __future__ import annotations

import uuid
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.functional import LazyObject

from apps.core.models import TimeStampedModel
from apps.crm.models import AppendOnlyModel, Lead
from apps.inquiries.models import ProjectInquiry

USER = settings.AUTH_USER_MODEL
ZERO = Decimal("0.00")


class _PrivateStorage(LazyObject):
    """PRIVATE_MEDIA_ROOT (never served by nginx); files only via authorised endpoints."""

    def _setup(self):
        self._wrapped = FileSystemStorage(location=settings.PRIVATE_MEDIA_ROOT, base_url=None)


private_storage = _PrivateStorage()


def get_private_storage():
    return private_storage


def proposal_pdf_path(instance, filename: str) -> str:
    return f"proposals/{instance.proposal_id}/v{instance.version_number}-{uuid.uuid4().hex}{Path(filename).suffix.lower() or '.pdf'}"


class ProposalSettings(models.Model):
    """Singleton (pk=1): defaults applied to new proposals and links."""

    default_currency = models.CharField(max_length=3, default="INR")
    default_validity_days = models.PositiveSmallIntegerField(default=30, validators=[MinValueValidator(1), MaxValueValidator(365)])
    link_expiry_days = models.PositiveSmallIntegerField(
        default=30, validators=[MinValueValidator(1), MaxValueValidator(180)],
        help_text="How long a client link can be opened. Responding also requires the proposal's valid-until date.",
    )
    default_payment_terms = models.TextField(blank=True)
    default_terms_and_conditions = models.TextField(blank=True)
    # Shown on the proposal's "prepared by" block and pricing. Have the accountant confirm
    # the legal name, tax registration and the tax note before the first real proposal.
    company_legal_name = models.CharField(max_length=160, blank=True, help_text="Only if the business is formally registered: its registered name. Leave empty otherwise.")
    company_tax_id = models.CharField(max_length=60, blank=True, help_text="Only if the business holds one: the tax registration number. Leave empty otherwise.")
    tax_note = models.CharField(max_length=300, blank=True, help_text="Printed under the price summary, e.g. how taxes are treated.")
    attach_pdf = models.BooleanField(default=True, help_text="Attach the PDF to the proposal email (the secure link is always included).")
    updated_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "proposal settings"

    @classmethod
    def load(cls) -> ProposalSettings:
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class TaxRate(TimeStampedModel):
    """Reusable tax definition. Versions keep their own snapshot (ProposalTax)."""

    name = models.CharField(max_length=80)
    rate = models.DecimalField(max_digits=6, decimal_places=3, help_text="Percent, e.g. 18.000")
    description = models.CharField(max_length=240, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["name", "id"]
        constraints = [models.CheckConstraint(condition=Q(rate__gte=0) & Q(rate__lte=100), name="proposals_taxrate_range")]

    def __str__(self) -> str:
        return f"{self.name} ({self.rate.normalize()}%)"


class ProposalTemplate(TimeStampedModel):
    """Reusable starting content. Applying it copies the content; nothing stays linked."""

    name = models.CharField(max_length=120)
    description = models.CharField(max_length=300, blank=True)
    service_type = models.CharField(max_length=10, choices=ProjectInquiry.ProjectType.choices, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    content = models.JSONField(default=dict, blank=True)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["name", "id"]

    def __str__(self) -> str:
        return self.name


class ProposalStatus(models.TextChoices):
    DRAFT = "DRAFT", "Draft"
    INTERNAL_REVIEW = "INTERNAL_REVIEW", "Internal review"
    APPROVED = "APPROVED", "Approved to send"
    SENT = "SENT", "Sent"
    VIEWED = "VIEWED", "Viewed"
    ACCEPTED = "ACCEPTED", "Accepted"
    REJECTED = "REJECTED", "Rejected"
    EXPIRED = "EXPIRED", "Expired"
    WITHDRAWN = "WITHDRAWN", "Withdrawn"


class Proposal(TimeStampedModel):
    # Set from the primary key right after insert (unique without "count + 1").
    proposal_number = models.CharField(max_length=24, unique=True, null=True, blank=True, editable=False)
    lead = models.ForeignKey(Lead, on_delete=models.PROTECT, related_name="proposals")
    title = models.CharField(max_length=200)
    status = models.CharField(max_length=16, choices=ProposalStatus.choices, default=ProposalStatus.DRAFT, db_index=True)
    current_version = models.ForeignKey("ProposalVersion", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    internal_notes = models.TextField(blank=True, help_text="Staff only. Never shown to the client, in previews, PDFs or emails.")
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["status", "created_at"])]
        constraints = [models.CheckConstraint(condition=Q(status__in=ProposalStatus.values), name="proposals_valid_status")]

    def __str__(self) -> str:
        return f"{self.proposal_number or 'PRO-?'} {self.title}"


class DiscountType(models.TextChoices):
    NONE = "NONE", "No discount"
    PERCENT = "PERCENT", "Percentage"
    FIXED = "FIXED", "Fixed amount"


class ProposalVersion(models.Model):
    proposal = models.ForeignKey(Proposal, on_delete=models.CASCADE, related_name="versions")
    version_number = models.PositiveIntegerField()
    revision_reason = models.TextField(blank=True)

    title = models.CharField(max_length=200)
    client_name = models.CharField(max_length=160, blank=True)
    client_company = models.CharField(max_length=160, blank=True)
    client_email = models.EmailField(blank=True)

    project_description = models.TextField(blank=True)
    scope_of_work = models.TextField(blank=True)
    technical_approach = models.TextField(blank=True)
    assumptions = models.TextField(blank=True)
    client_responsibilities = models.TextField(blank=True)
    timeline_summary = models.TextField(blank=True)
    payment_terms = models.TextField(blank=True)
    terms_and_conditions = models.TextField(blank=True)
    # Optional sections keyed by apps.proposals.outline.EXTRA_SECTIONS (only non-empty ones are kept).
    sections = models.JSONField(default=dict, blank=True)

    valid_until = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=3)
    discount_type = models.CharField(max_length=8, choices=DiscountType.choices, default=DiscountType.NONE)
    discount_value = models.DecimalField(max_digits=14, decimal_places=2, default=ZERO)

    # Computed by apps.proposals.pricing - never accepted from clients of the API.
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=ZERO)
    discount_amount = models.DecimalField(max_digits=14, decimal_places=2, default=ZERO)
    taxable_amount = models.DecimalField(max_digits=14, decimal_places=2, default=ZERO)
    tax_total = models.DecimalField(max_digits=14, decimal_places=2, default=ZERO)
    total = models.DecimalField(max_digits=14, decimal_places=2, default=ZERO)

    locked_at = models.DateTimeField(null=True, blank=True, help_text="Set when sent; the version is immutable afterwards.")
    sent_at = models.DateTimeField(null=True, blank=True)
    pdf_file = models.FileField(storage=get_private_storage, upload_to=proposal_pdf_path, max_length=300, blank=True)
    pdf_sha256 = models.CharField(max_length=64, blank=True)
    pdf_generated_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["proposal", "version_number"]
        constraints = [
            models.UniqueConstraint(fields=["proposal", "version_number"], name="proposals_unique_version_number"),
            models.CheckConstraint(condition=Q(discount_type__in=DiscountType.values), name="proposals_valid_discount_type"),
            models.CheckConstraint(
                condition=Q(discount_value__gte=0) & Q(subtotal__gte=0) & Q(discount_amount__gte=0) & Q(tax_total__gte=0) & Q(total__gte=0),
                name="proposals_version_non_negative",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.proposal} v{self.version_number}"

    @property
    def is_locked(self) -> bool:
        return self.locked_at is not None


class LineItemCategory(models.TextChoices):
    SERVICE = "SERVICE", "Service"
    DEVELOPMENT = "DEVELOPMENT", "Development"
    DESIGN = "DESIGN", "Design"
    MAINTENANCE = "MAINTENANCE", "Maintenance & support"
    HOSTING = "HOSTING", "Hosting & infrastructure"
    LICENSE = "LICENSE", "Licences & third-party"
    OTHER = "OTHER", "Other"


class Billing(models.TextChoices):
    ONE_TIME = "ONE_TIME", "One-time"
    MONTHLY = "MONTHLY", "Per month"
    QUARTERLY = "QUARTERLY", "Per quarter"
    YEARLY = "YEARLY", "Per year"


class ProposalLineItem(models.Model):
    version = models.ForeignKey(ProposalVersion, on_delete=models.CASCADE, related_name="line_items")
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=12, choices=LineItemCategory.choices, default=LineItemCategory.SERVICE)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit = models.CharField(max_length=30, blank=True)
    unit_price = models.DecimalField(max_digits=14, decimal_places=2)
    # Line discount in percent; line_total is the amount after it.
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=ZERO)
    line_total = models.DecimalField(max_digits=14, decimal_places=2)
    # Optional items are offered but NOT part of the total. Recurring items (billing other
    # than one-time) are listed separately per period and are NOT part of the total either.
    is_optional = models.BooleanField(default=False)
    billing = models.CharField(max_length=10, choices=Billing.choices, default=Billing.ONE_TIME)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]
        constraints = [
            models.CheckConstraint(condition=Q(quantity__gt=0) & Q(unit_price__gte=0) & Q(line_total__gte=0), name="proposals_line_item_values"),
            models.CheckConstraint(condition=Q(discount_percent__gte=0) & Q(discount_percent__lte=100), name="proposals_line_item_discount"),
            models.CheckConstraint(condition=Q(billing__in=["ONE_TIME", "MONTHLY", "QUARTERLY", "YEARLY"]), name="proposals_line_item_billing"),
        ]

    @property
    def in_total(self) -> bool:
        return not self.is_optional and self.billing == Billing.ONE_TIME


class ProposalDeliverable(models.Model):
    version = models.ForeignKey(ProposalVersion, on_delete=models.CASCADE, related_name="deliverables")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    quantity = models.CharField(max_length=60, blank=True, help_text="Quantity or scope, e.g. '12 screens'.")
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]


class ProposalPhase(models.Model):
    version = models.ForeignKey(ProposalVersion, on_delete=models.CASCADE, related_name="phases")
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    duration = models.CharField(max_length=60, blank=True, help_text="e.g. '2 weeks'")
    sequence = models.CharField(max_length=60, blank=True, help_text="Estimated start or order, e.g. 'Week 3'")
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]


class ProposalTax(models.Model):
    """Snapshot of a tax as applied to a version (name, rate and amount frozen)."""

    version = models.ForeignKey(ProposalVersion, on_delete=models.CASCADE, related_name="taxes")
    tax_rate = models.ForeignKey(TaxRate, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    name = models.CharField(max_length=80)
    rate = models.DecimalField(max_digits=6, decimal_places=3)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]


class PaymentScheduleItem(models.Model):
    version = models.ForeignKey(ProposalVersion, on_delete=models.CASCADE, related_name="payment_schedule")
    description = models.CharField(max_length=200)
    percentage = models.DecimalField(max_digits=6, decimal_places=3, null=True, blank=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    due_condition = models.CharField(max_length=200, blank=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gte=0) & (Q(percentage__isnull=True) | (Q(percentage__gt=0) & Q(percentage__lte=100))),
                name="proposals_schedule_values",
            ),
        ]


class ProposalStatusChange(AppendOnlyModel):
    proposal = models.ForeignKey(Proposal, on_delete=models.CASCADE, related_name="status_changes")
    version = models.ForeignKey(ProposalVersion, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    from_status = models.CharField(max_length=16, choices=ProposalStatus.choices, blank=True)
    to_status = models.CharField(max_length=16, choices=ProposalStatus.choices)
    reason = models.TextField(blank=True)
    changed_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Who acted when it was not staff, e.g. "Client: Jane Doe <jane@acme.test>" or "System".
    actor_label = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["created_at", "id"]


class LinkDelivery(models.TextChoices):
    NOT_SENT = "not_sent", "Not sent"
    EMAILED = "emailed", "Accepted by the mail server"
    FAILED = "failed", "Email failed"
    MANUAL = "manual", "Email not configured - link shared manually"


class ProposalAccessLink(models.Model):
    version = models.ForeignKey(ProposalVersion, on_delete=models.CASCADE, related_name="links")
    recipient_email = models.EmailField()
    # SHA-256 of the raw token. The raw token exists only in the link given to the client.
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    revoke_reason = models.CharField(max_length=200, blank=True)
    delivery_status = models.CharField(max_length=10, choices=LinkDelivery.choices, default=LinkDelivery.NOT_SENT)
    send_count = models.PositiveSmallIntegerField(default=0)
    last_sent_at = models.DateTimeField(null=True, blank=True)
    first_viewed_at = models.DateTimeField(null=True, blank=True)
    last_viewed_at = models.DateTimeField(null=True, blank=True)
    view_count = models.PositiveIntegerField(default=0)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["version", "revoked_at"])]

    @property
    def is_active(self) -> bool:
        return self.revoked_at is None and timezone.now() < self.expires_at


class ResponseDecision(models.TextChoices):
    ACCEPTED = "ACCEPTED", "Accepted"
    REJECTED = "REJECTED", "Rejected"


class ProposalResponse(models.Model):
    """The client's decision on one exact version (at most one per version)."""

    version = models.OneToOneField(ProposalVersion, on_delete=models.CASCADE, related_name="response")
    access_link = models.ForeignKey(ProposalAccessLink, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decision = models.CharField(max_length=8, choices=ResponseDecision.choices)
    comment = models.TextField(blank=True)
    responder_name = models.CharField(max_length=160)
    responder_email = models.EmailField()
    acknowledgement_text = models.TextField(blank=True)
    acknowledged = models.BooleanField(default=False)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(decision__in=["ACCEPTED", "REJECTED"]), name="proposals_valid_decision")]


class ProposalComment(models.Model):
    """A question or comment from the client that is not a decision."""

    version = models.ForeignKey(ProposalVersion, on_delete=models.CASCADE, related_name="comments")
    access_link = models.ForeignKey(ProposalAccessLink, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    name = models.CharField(max_length=160)
    email = models.EmailField()
    message = models.TextField()
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
