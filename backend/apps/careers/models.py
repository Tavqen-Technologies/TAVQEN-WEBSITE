from __future__ import annotations

import uuid
from pathlib import Path

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.utils.functional import LazyObject

from apps.core.models import PublishableModel, SeoFieldsMixin, SluggedMixin, TimeStampedModel
from apps.core.validators import validate_string_list


class PrivateStorage(LazyObject):
    """Storage outside MEDIA_ROOT. Files are only reachable through the
    authenticated admin download endpoint."""

    def _setup(self):
        self._wrapped = FileSystemStorage(location=settings.PRIVATE_MEDIA_ROOT, base_url=None)


private_storage = PrivateStorage()


def get_private_storage():
    """Callable storage so migrations don't embed an absolute filesystem path."""
    return private_storage


def resume_upload_path(instance, filename: str) -> str:
    ext = Path(filename).suffix.lower()
    return f"resumes/{uuid.uuid4().hex}{ext}"


class JobOpening(SluggedMixin, PublishableModel, SeoFieldsMixin):
    class EmploymentType(models.TextChoices):
        FULL_TIME = "full_time", "Full-time"
        PART_TIME = "part_time", "Part-time"
        CONTRACT = "contract", "Contract"
        INTERNSHIP = "internship", "Internship"

    class Workplace(models.TextChoices):
        ONSITE = "onsite", "On-site"
        HYBRID = "hybrid", "Hybrid"
        REMOTE = "remote", "Remote"

    title = models.CharField(max_length=160)
    department = models.CharField(max_length=80, blank=True)
    location = models.CharField(max_length=120, blank=True)
    employment_type = models.CharField(
        max_length=12, choices=EmploymentType.choices, default=EmploymentType.FULL_TIME, db_index=True
    )
    workplace = models.CharField(max_length=8, choices=Workplace.choices, default=Workplace.ONSITE)
    summary = models.CharField(max_length=320, blank=True)
    description = models.TextField(blank=True)
    responsibilities = models.JSONField(default=list, blank=True, validators=[validate_string_list])
    requirements = models.JSONField(default=list, blank=True, validators=[validate_string_list])
    nice_to_have = models.JSONField(default=list, blank=True, validators=[validate_string_list])
    closes_on = models.DateField(null=True, blank=True)
    # Redesign additions (all optional; leave compensation blank unless approved for publication).
    code = models.CharField(max_length=20, blank=True, help_text="Reference shown on the role, e.g. ENG-01.")
    experience = models.CharField(max_length=40, blank=True, help_text="e.g. 2-5 Years")
    compensation = models.CharField(max_length=60, blank=True, help_text="Only publish an approved salary range.")
    tech_stack = models.JSONField(default=list, blank=True, validators=[validate_string_list])

    class Meta(PublishableModel.Meta):
        pass

    def __str__(self) -> str:
        return self.title

    @property
    def is_internship(self) -> bool:
        return self.employment_type == self.EmploymentType.INTERNSHIP


class JobApplication(TimeStampedModel):
    class Status(models.TextChoices):
        NEW = "new", "New"
        REVIEWING = "reviewing", "Reviewing"
        SHORTLISTED = "shortlisted", "Shortlisted"
        REJECTED = "rejected", "Not progressing"
        HIRED = "hired", "Hired"

    opening = models.ForeignKey(
        JobOpening, null=True, blank=True, on_delete=models.SET_NULL, related_name="applications"
    )
    position = models.CharField(max_length=160, help_text="Position title at time of application.")
    name = models.CharField(max_length=120)
    email = models.EmailField(db_index=True)
    phone = models.CharField(max_length=40, blank=True)
    resume = models.FileField(storage=get_private_storage, upload_to=resume_upload_path)
    resume_original_name = models.CharField(max_length=255, blank=True)
    portfolio_url = models.URLField(blank=True)
    linkedin_url = models.URLField(blank=True)
    cover_message = models.TextField()
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.NEW, db_index=True)
    internal_notes = models.TextField(blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.name} - {self.position}"

    def delete(self, *args, **kwargs):
        name = self.resume.name
        super().delete(*args, **kwargs)
        if name:
            private_storage.delete(name)
