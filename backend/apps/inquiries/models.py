from __future__ import annotations

from django.db import models

from apps.core.models import TimeStampedModel


class ProjectInquiry(TimeStampedModel):
    """Every message sent from the contact page.

    A single model covers project inquiries, general questions and business
    collaboration requests (``inquiry_type``) so the team works from one inbox.
    """

    class InquiryType(models.TextChoices):
        PROJECT = "project", "Start a project"
        GENERAL = "general", "General inquiry"
        COLLABORATION = "collaboration", "Business collaboration"

    class ProjectType(models.TextChoices):
        WEB = "web", "Web application"
        MOBILE = "mobile", "Mobile application"
        SOFTWARE = "software", "Custom software"
        GAME = "game", "Game development"
        DESIGN = "design", "UI/UX design"
        BACKEND = "backend", "Backend & APIs"
        CLOUD = "cloud", "Cloud & deployment"
        PRODUCT = "product", "Digital product"
        AI = "ai", "AI solutions & automation"
        OTHER = "other", "Something else"

    class ContactMethod(models.TextChoices):
        EMAIL = "email", "Email"
        PHONE = "phone", "Phone"
        VIDEO = "video", "Video call"

    class Status(models.TextChoices):
        NEW = "new", "New"
        IN_PROGRESS = "in_progress", "In progress"
        CLOSED = "closed", "Closed"
        SPAM = "spam", "Spam"

    inquiry_type = models.CharField(max_length=14, choices=InquiryType.choices, default=InquiryType.PROJECT, db_index=True)
    name = models.CharField(max_length=120)
    email = models.EmailField(db_index=True)
    phone = models.CharField(max_length=40, blank=True)
    company = models.CharField(max_length=160, blank=True)
    project_type = models.CharField(max_length=10, choices=ProjectType.choices, blank=True)
    # All services the visitor selected (ProjectType values). project_type keeps the first one
    # so existing CRM rules, filters and notifications continue to work unchanged.
    services = models.JSONField(default=list, blank=True)
    description = models.TextField()
    budget_range = models.CharField(max_length=60, blank=True)
    timeline = models.CharField(max_length=60, blank=True)
    reference_url = models.URLField(blank=True)
    preferred_contact = models.CharField(max_length=6, choices=ContactMethod.choices, default=ContactMethod.EMAIL)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.NEW, db_index=True)
    internal_notes = models.TextField(blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "project inquiries"
        indexes = [models.Index(fields=["status", "created_at"])]

    def __str__(self) -> str:
        return f"{self.name} <{self.email}> ({self.get_inquiry_type_display()})"
