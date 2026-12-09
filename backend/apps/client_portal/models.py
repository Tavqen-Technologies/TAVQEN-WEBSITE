"""
Client Portal data model.

Tenancy: every client-facing record hangs off a ClientOrganization. Client
users are ordinary ``accounts.User`` rows with ``role=CLIENT`` (never a CMS
role) joined to organizations through ClientMembership.

Deletion policy: business history (projects, tickets, documents, approvals,
invoices, payments) uses PROTECT towards the organization/project so nothing
is lost by accident; organizations are archived, not deleted. User links use
SET_NULL so removing an account never erases what it did.

Tavqen TIMS is intentionally not referenced anywhere in this module.
"""

from __future__ import annotations

import uuid
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.db.models import Q, Sum
from django.utils import timezone
from django.utils.functional import LazyObject
from django.utils.text import slugify

USER = settings.AUTH_USER_MODEL


class _PrivateStorage(LazyObject):
    """Outside MEDIA_ROOT: files are only reachable through authorised download endpoints."""

    def _setup(self):
        self._wrapped = FileSystemStorage(location=settings.PRIVATE_MEDIA_ROOT, base_url=None)


private_storage = _PrivateStorage()


def get_private_storage():
    return private_storage


def client_file_path(instance, filename: str) -> str:
    ext = Path(filename).suffix.lower()
    org_id = getattr(instance, "organization_id", None) or getattr(getattr(instance, "ticket", None), "organization_id", "x")
    return f"client_portal/{org_id}/{uuid.uuid4().hex}{ext}"


class Stamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


# ---------------------------------------------------------------------------
# Organizations, members, invitations
# ---------------------------------------------------------------------------


class ClientOrganization(Stamped):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending approval"
        ACTIVE = "ACTIVE", "Active"
        SUSPENDED = "SUSPENDED", "Suspended"
        ARCHIVED = "ARCHIVED", "Archived"

    class Type(models.TextChoices):
        COMPANY = "COMPANY", "Company"
        STARTUP = "STARTUP", "Startup"
        NONPROFIT = "NONPROFIT", "Non-profit"
        GOVERNMENT = "GOVERNMENT", "Government"
        INDIVIDUAL = "INDIVIDUAL", "Individual"
        OTHER = "OTHER", "Other"

    organization_name = models.CharField(max_length=160)
    organization_slug = models.SlugField(max_length=170, unique=True, blank=True)
    organization_type = models.CharField(max_length=12, choices=Type.choices, default=Type.COMPANY)
    primary_contact_name = models.CharField(max_length=160)
    primary_contact_email = models.EmailField()
    contact_phone = models.CharField(max_length=40, blank=True)
    website = models.URLField(blank=True)
    billing_address = models.TextField(blank=True)
    country = models.CharField(max_length=80, blank=True)
    organization_status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    # Owners may invite colleagues (never owners, never staff). Staff can turn this off.
    allow_owner_invitations = models.BooleanField(default=True)
    internal_notes = models.TextField(blank=True, help_text="Staff only. Never shown to clients.")
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    approved_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["organization_name"]

    def __str__(self) -> str:
        return self.organization_name

    @property
    def is_active(self) -> bool:
        return self.organization_status == self.Status.ACTIVE

    def save(self, *args, **kwargs):
        if not self.organization_slug:
            base = (slugify(self.organization_name) or "client")[:150]
            slug, n = base, 2
            while ClientOrganization.objects.filter(organization_slug=slug).exclude(pk=self.pk).exists():
                slug, n = f"{base}-{n}", n + 1
            self.organization_slug = slug
        super().save(*args, **kwargs)


class ClientRole(models.TextChoices):
    OWNER = "ORGANIZATION_OWNER", "Organization owner"
    PROJECT_MANAGER = "PROJECT_MANAGER", "Project manager"
    MEMBER = "MEMBER", "Member"
    FINANCE = "FINANCE_CONTACT", "Finance contact"


class ClientMembership(Stamped):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        SUSPENDED = "SUSPENDED", "Suspended"
        REVOKED = "REVOKED", "Removed"

    organization = models.ForeignKey(ClientOrganization, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="client_memberships")
    role = models.CharField(max_length=20, choices=ClientRole.choices, default=ClientRole.MEMBER)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    # Per-member capability overrides: {"view_invoices": true, ...}. See permissions.CAPABILITIES.
    permission_overrides = models.JSONField(default=dict, blank=True)
    job_title = models.CharField(max_length=120, blank=True)
    invited_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    email_verified_at = models.DateTimeField(null=True, blank=True)
    joined_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["organization", "role", "user__email"]
        constraints = [models.UniqueConstraint(fields=["organization", "user"], name="unique_client_membership")]
        indexes = [models.Index(fields=["user", "status"])]

    def __str__(self) -> str:
        return f"{self.user} @ {self.organization} ({self.role})"


class ClientInvitation(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        ACCEPTED = "ACCEPTED", "Accepted"
        EXPIRED = "EXPIRED", "Expired"
        REVOKED = "REVOKED", "Revoked"

    class Delivery(models.TextChoices):
        NOT_SENT = "not_sent", "Not sent"
        EMAILED = "emailed", "Emailed"
        FAILED = "failed", "Email failed"
        MANUAL = "manual", "Email not configured - link shared manually"

    organization = models.ForeignKey(ClientOrganization, on_delete=models.CASCADE, related_name="invitations")
    email = models.EmailField(db_index=True)
    invited_role = models.CharField(max_length=20, choices=ClientRole.choices)
    # SHA-256 of the raw token. The raw token exists only in the emailed link.
    token_hash = models.CharField(max_length=64, unique=True)
    invited_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    invited_by_client = models.BooleanField(default=False)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    delivery_status = models.CharField(max_length=10, choices=Delivery.choices, default=Delivery.NOT_SENT)
    send_count = models.PositiveSmallIntegerField(default=0)
    last_sent_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField()
    accepted_at = models.DateTimeField(null=True, blank=True)
    accepted_user = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            # At most one live invitation per organization + email.
            models.UniqueConstraint(fields=["organization", "email"], condition=Q(status="PENDING"), name="unique_pending_client_invitation"),
        ]

    def __str__(self) -> str:
        return f"{self.email} → {self.organization}"

    @property
    def is_expired(self) -> bool:
        return timezone.now() >= self.expires_at

    @property
    def effective_status(self) -> str:
        if self.status == self.Status.PENDING and self.is_expired:
            return self.Status.EXPIRED
        return self.status


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------


class ClientProject(Stamped):
    class Status(models.TextChoices):
        PLANNING = "PLANNING", "Planning"
        NOT_STARTED = "NOT_STARTED", "Not started"
        IN_PROGRESS = "IN_PROGRESS", "In progress"
        ON_HOLD = "ON_HOLD", "On hold"
        REVIEW = "REVIEW", "In review"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    class Visibility(models.TextChoices):
        CLIENT = "CLIENT", "Visible to the client"
        INTERNAL = "INTERNAL", "Internal - hidden from the client"

    organization = models.ForeignKey(ClientOrganization, on_delete=models.PROTECT, related_name="projects")
    project_name = models.CharField(max_length=160)
    project_slug = models.SlugField(max_length=170, blank=True)
    project_code = models.CharField(max_length=30, blank=True)
    short_description = models.CharField(max_length=300, blank=True)
    description = models.TextField(blank=True)
    project_status = models.CharField(max_length=12, choices=Status.choices, default=Status.PLANNING, db_index=True)
    start_date = models.DateField(null=True, blank=True)
    estimated_end_date = models.DateField(null=True, blank=True)
    actual_end_date = models.DateField(null=True, blank=True)
    visibility = models.CharField(max_length=10, choices=Visibility.choices, default=Visibility.INTERNAL, db_index=True)
    internal_notes = models.TextField(blank=True)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Tavqen staff responsible for the project (internal only, never shown to clients).
    # Staff with only "assigned" access (e.g. the support team) see these projects and their
    # documents and approvals; see client_portal.permissions.scope_by_project.
    assigned_staff = models.ManyToManyField(USER, blank=True, related_name="assigned_client_projects")
    # Client-facing: the Tavqen person the client deals with. Only their name is shown to clients.
    client_contact = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="client_contact_projects")

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "project_slug"], name="unique_client_project_slug"),
            models.UniqueConstraint(fields=["project_code"], condition=~Q(project_code=""), name="unique_client_project_code"),
        ]

    def __str__(self) -> str:
        return self.project_name

    def save(self, *args, **kwargs):
        if not self.project_slug:
            base = (slugify(self.project_name) or "project")[:150]
            slug, n = base, 2
            while ClientProject.objects.filter(organization_id=self.organization_id, project_slug=slug).exclude(pk=self.pk).exists():
                slug, n = f"{base}-{n}", n + 1
            self.project_slug = slug
        super().save(*args, **kwargs)


class ClientProjectMember(models.Model):
    """Grants a member of the project's organization access to the project."""

    project = models.ForeignKey(ClientProject, on_delete=models.CASCADE, related_name="members")
    membership = models.ForeignKey(ClientMembership, on_delete=models.CASCADE, related_name="project_access")
    added_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["project", "membership"], name="unique_client_project_member")]


class ProjectMilestone(Stamped):
    class Status(models.TextChoices):
        UPCOMING = "UPCOMING", "Upcoming"
        IN_PROGRESS = "IN_PROGRESS", "In progress"
        COMPLETED = "COMPLETED", "Completed"
        BLOCKED = "BLOCKED", "Blocked"

    project = models.ForeignKey(ClientProject, on_delete=models.CASCADE, related_name="milestones")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.UPCOMING)
    start_date = models.DateField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "due_date", "id"]

    def __str__(self) -> str:
        return self.title


class ProjectUpdate(Stamped):
    class Visibility(models.TextChoices):
        CLIENT = "CLIENT", "Published to the client"
        INTERNAL = "INTERNAL", "Internal draft"

    project = models.ForeignKey(ClientProject, on_delete=models.CASCADE, related_name="updates")
    title = models.CharField(max_length=200)
    message = models.TextField()
    visibility = models.CharField(max_length=10, choices=Visibility.choices, default=Visibility.INTERNAL, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Related shared documents. Clients only ever see the ones their membership can open
    # (permissions.documents_for); attaching never widens a document's visibility.
    documents = models.ManyToManyField("ClientDocument", blank=True, related_name="updates")

    class Meta:
        ordering = ["-published_at", "-created_at"]

    def __str__(self) -> str:
        return self.title


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------


class ClientDocument(models.Model):
    class Category(models.TextChoices):
        PROPOSAL = "PROPOSAL", "Proposal"
        CONTRACT = "CONTRACT", "Contract"
        INVOICE = "INVOICE", "Invoice"
        RECEIPT = "RECEIPT", "Receipt"
        PROJECT = "PROJECT", "Project document"
        DESIGN = "DESIGN", "Design"
        DELIVERABLE = "DELIVERABLE", "Deliverable"
        OTHER = "OTHER", "Other"

    class Visibility(models.TextChoices):
        ORGANIZATION = "ORGANIZATION", "Everyone in the organization with document access"
        PROJECT = "PROJECT", "Members of the project"
        FINANCE = "FINANCE", "Owners and finance contacts"
        OWNERS = "OWNERS", "Organization owners only"
        STAFF = "STAFF", "Tavqen staff only (private)"

    organization = models.ForeignKey(ClientOrganization, on_delete=models.PROTECT, related_name="documents")
    project = models.ForeignKey(ClientProject, null=True, blank=True, on_delete=models.PROTECT, related_name="documents")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=12, choices=Category.choices, default=Category.OTHER, db_index=True)
    file = models.FileField(storage=get_private_storage, upload_to=client_file_path, max_length=300)
    original_filename = models.CharField(max_length=200)
    content_type = models.CharField(max_length=100, blank=True)
    size_bytes = models.PositiveIntegerField(default=0)
    visibility = models.CharField(max_length=12, choices=Visibility.choices, default=Visibility.STAFF, db_index=True)
    # Replacing a file keeps the previous version as its own (hidden) row.
    previous_version = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    is_current = models.BooleanField(default=True, db_index=True)
    version_number = models.PositiveIntegerField(default=1)
    uploaded_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    uploaded_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-uploaded_at"]

    def __str__(self) -> str:
        return self.title


# ---------------------------------------------------------------------------
# Support
# ---------------------------------------------------------------------------


class SupportTicket(Stamped):
    class Category(models.TextChoices):
        GENERAL = "GENERAL", "General"
        TECHNICAL = "TECHNICAL", "Technical"
        PROJECT = "PROJECT", "Project"
        BILLING = "BILLING", "Billing"
        OTHER = "OTHER", "Other"

    class Priority(models.TextChoices):
        LOW = "LOW", "Low"
        NORMAL = "NORMAL", "Normal"
        HIGH = "HIGH", "High"
        URGENT = "URGENT", "Urgent"

    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        IN_PROGRESS = "IN_PROGRESS", "In progress"
        WAITING_FOR_CLIENT = "WAITING_FOR_CLIENT", "Waiting for you"
        WAITING_FOR_TAVQEN = "WAITING_FOR_TAVQEN", "Waiting for Tavqen"
        RESOLVED = "RESOLVED", "Resolved"
        CLOSED = "CLOSED", "Closed"

    organization = models.ForeignKey(ClientOrganization, on_delete=models.PROTECT, related_name="tickets")
    project = models.ForeignKey(ClientProject, null=True, blank=True, on_delete=models.PROTECT, related_name="tickets")
    ticket_number = models.CharField(max_length=20, unique=True, blank=True)
    subject = models.CharField(max_length=200)
    description = models.TextField()
    category = models.CharField(max_length=10, choices=Category.choices, default=Category.GENERAL, db_index=True)
    priority = models.CharField(max_length=8, choices=Priority.choices, default=Priority.NORMAL, db_index=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN, db_index=True)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    assigned_to = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="assigned_client_tickets")
    closed_at = models.DateTimeField(null=True, blank=True)
    last_activity_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-last_activity_at"]
        indexes = [models.Index(fields=["organization", "status"])]

    def __str__(self) -> str:
        return f"{self.ticket_number} {self.subject}"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.ticket_number:
            self.ticket_number = f"TKT-{self.pk:06d}"
            super().save(update_fields=["ticket_number"])


class SupportMessage(Stamped):
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    from_staff = models.BooleanField(default=False)
    # Staff-only notes on a ticket. Never returned by client endpoints.
    is_internal = models.BooleanField(default=False)
    message = models.TextField()

    class Meta:
        ordering = ["created_at", "id"]


class SupportAttachment(models.Model):
    message = models.ForeignKey(SupportMessage, on_delete=models.CASCADE, related_name="attachments")
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name="attachments")
    file = models.FileField(storage=get_private_storage, upload_to=client_file_path, max_length=300)
    original_filename = models.CharField(max_length=200)
    content_type = models.CharField(max_length=100, blank=True)
    size_bytes = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)


# ---------------------------------------------------------------------------
# Approvals
# ---------------------------------------------------------------------------


class ClientApproval(models.Model):
    class Type(models.TextChoices):
        DESIGN = "DESIGN", "Design approval"
        UI_UX = "UI_UX", "UI/UX approval"
        DOCUMENT = "DOCUMENT", "Document approval"
        DELIVERABLE = "DELIVERABLE", "Deliverable approval"
        MILESTONE = "MILESTONE", "Milestone approval"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Waiting for your decision"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Changes requested"
        CANCELLED = "CANCELLED", "Cancelled"

    organization = models.ForeignKey(ClientOrganization, on_delete=models.PROTECT, related_name="approvals")
    project = models.ForeignKey(ClientProject, on_delete=models.PROTECT, related_name="approvals")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    approval_type = models.CharField(max_length=12, choices=Type.choices, default=Type.DELIVERABLE)
    document = models.ForeignKey(ClientDocument, null=True, blank=True, on_delete=models.SET_NULL, related_name="approvals")
    milestone = models.ForeignKey(ProjectMilestone, null=True, blank=True, on_delete=models.SET_NULL, related_name="approvals")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    requested_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    requested_at = models.DateTimeField(auto_now_add=True)
    due_date = models.DateField(null=True, blank=True)
    responded_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    responded_at = models.DateTimeField(null=True, blank=True)
    response_comment = models.TextField(blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    # Incremented each time staff resubmit the request after changes were requested.
    round = models.PositiveSmallIntegerField(default=1)

    class Meta:
        ordering = ["-requested_at"]

    def __str__(self) -> str:
        return self.title


class ClientApprovalResponse(models.Model):
    """Append-only history of every decision on an approval request (never edited)."""

    class Decision(models.TextChoices):
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Changes requested"

    approval = models.ForeignKey(ClientApproval, on_delete=models.CASCADE, related_name="responses")
    round = models.PositiveSmallIntegerField(default=1)
    decision = models.CharField(max_length=10, choices=Decision.choices)
    comment = models.TextField(blank=True)
    responded_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # The exact document version the client looked at when deciding.
    document = models.ForeignKey(ClientDocument, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    document_version = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        constraints = [models.UniqueConstraint(fields=["approval", "round"], name="unique_client_approval_round_response")]


# ---------------------------------------------------------------------------
# Billing (no payment gateway: staff record payments actually received)
# ---------------------------------------------------------------------------


class ClientInvoice(Stamped):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        ISSUED = "ISSUED", "Issued"
        PARTIALLY_PAID = "PARTIALLY_PAID", "Partially paid"
        PAID = "PAID", "Paid"
        OVERDUE = "OVERDUE", "Overdue"
        CANCELLED = "CANCELLED", "Cancelled"

    organization = models.ForeignKey(ClientOrganization, on_delete=models.PROTECT, related_name="invoices")
    project = models.ForeignKey(ClientProject, null=True, blank=True, on_delete=models.PROTECT, related_name="invoices")
    invoice_number = models.CharField(max_length=40, unique=True)
    issue_date = models.DateField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=3, default="USD")
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT, db_index=True)
    description = models.TextField(blank=True)
    internal_notes = models.TextField(blank=True, help_text="Staff only.")
    # Shown to the client (bank details, reference to quote...). No payment gateway.
    payment_instructions = models.TextField(blank=True)
    invoice_document = models.ForeignKey(ClientDocument, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    issued_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-issue_date", "-created_at"]
        indexes = [models.Index(fields=["organization", "status"])]
        constraints = [
            models.CheckConstraint(condition=Q(subtotal__gte=0) & Q(tax_amount__gte=0), name="client_invoice_non_negative"),
        ]

    def __str__(self) -> str:
        return self.invoice_number

    @property
    def amount_paid(self) -> Decimal:
        return self.payments.aggregate(s=Sum("amount"))["s"] or Decimal("0.00")

    @property
    def balance_due(self) -> Decimal:
        return max(self.total_amount - self.amount_paid, Decimal("0.00"))

    @property
    def is_overdue(self) -> bool:
        return bool(
            self.due_date and self.due_date < timezone.localdate()
            and self.status in {self.Status.ISSUED, self.Status.PARTIALLY_PAID, self.Status.OVERDUE}
            and self.balance_due > 0
        )


class ClientPayment(models.Model):
    class Method(models.TextChoices):
        BANK_TRANSFER = "BANK_TRANSFER", "Bank transfer"
        CARD = "CARD", "Card"
        UPI = "UPI", "UPI"
        CHEQUE = "CHEQUE", "Cheque"
        CASH = "CASH", "Cash"
        OTHER = "OTHER", "Other"

    invoice = models.ForeignKey(ClientInvoice, on_delete=models.PROTECT, related_name="payments")
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    payment_date = models.DateField()
    payment_method = models.CharField(max_length=14, choices=Method.choices, default=Method.BANK_TRANSFER)
    transaction_reference = models.CharField(max_length=120, blank=True)
    notes = models.TextField(blank=True, help_text="Staff only.")
    recorded_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-payment_date", "-created_at"]
        constraints = [models.CheckConstraint(condition=Q(amount__gt=0), name="client_payment_positive")]


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------


class ClientNotification(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="client_notifications")
    organization = models.ForeignKey(ClientOrganization, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=40, db_index=True)
    title = models.CharField(max_length=200)
    body = models.CharField(max_length=300, blank=True)
    link = models.CharField(max_length=300, blank=True)
    # Prevents the same event notifying the same person twice.
    dedupe_key = models.CharField(max_length=120)
    read_at = models.DateTimeField(null=True, blank=True)
    emailed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "dedupe_key"], name="unique_client_notification")]
        indexes = [models.Index(fields=["user", "organization", "read_at"])]
