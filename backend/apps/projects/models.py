from __future__ import annotations

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.core.models import PublishableModel, SeoFieldsMixin, SluggedMixin, TimeStampedModel
from apps.core.validators import validate_string_list, validate_value_label_list
from apps.media_library.models import MediaAsset


class ProjectCategory(SluggedMixin, TimeStampedModel):
    slug_source = "name"
    name = models.CharField(max_length=80, unique=True)
    description = models.TextField(blank=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name_plural = "project categories"

    def __str__(self) -> str:
        return self.name


class Project(SluggedMixin, PublishableModel, SeoFieldsMixin):
    class Kind(models.TextChoices):
        CLIENT = "client", "Client project"
        INTERNAL = "internal", "Internal project"
        EXPERIMENTAL = "experimental", "Experimental project"

    class Progress(models.TextChoices):
        COMPLETED = "completed", "Completed"
        IN_DEVELOPMENT = "in_development", "In development"

    title = models.CharField(max_length=160)
    summary = models.CharField(max_length=300, blank=True)
    description = models.TextField(blank=True)
    kind = models.CharField(max_length=14, choices=Kind.choices, default=Kind.INTERNAL, db_index=True)
    progress = models.CharField(max_length=16, choices=Progress.choices, default=Progress.IN_DEVELOPMENT, db_index=True)
    category = models.ForeignKey(
        ProjectCategory, null=True, blank=True, on_delete=models.SET_NULL, related_name="projects"
    )
    client_name = models.CharField(max_length=160, blank=True, help_text="Only with the client's permission.")
    year = models.PositiveIntegerField(
        null=True, blank=True, validators=[MinValueValidator(2000), MaxValueValidator(2100)]
    )
    technologies = models.JSONField(default=list, blank=True, validators=[validate_string_list])
    challenge = models.TextField(blank=True)
    solution = models.TextField(blank=True)
    results = models.TextField(blank=True, help_text="Only verified, measurable outcomes.")
    live_url = models.URLField(blank=True)
    repository_url = models.URLField(blank=True)
    cover = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    is_featured = models.BooleanField(default=False, db_index=True)
    # Redesign additions (all optional).
    short_title = models.CharField(max_length=60, blank=True, help_text="Short label for project selectors.")
    impact = models.TextField(blank=True, help_text="Key impact statement. Only verified outcomes.")
    stats = models.JSONField(default=list, blank=True, validators=[validate_value_label_list])
    accent_color = models.CharField(max_length=7, blank=True, help_text="#RRGGBB accent for this project.")

    class Meta(PublishableModel.Meta):
        indexes = [models.Index(fields=["status", "is_featured", "display_order"])]

    def __str__(self) -> str:
        return self.title


class ProjectImage(TimeStampedModel):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="gallery")
    media = models.ForeignKey(MediaAsset, on_delete=models.CASCADE, related_name="+")
    caption = models.CharField(max_length=240, blank=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]
        constraints = [models.UniqueConstraint(fields=["project", "media"], name="unique_project_image")]


class CaseStudy(PublishableModel):
    """Long-form write-up attached to a single project."""

    project = models.OneToOneField(Project, on_delete=models.CASCADE, related_name="case_study")
    title = models.CharField(max_length=200)
    overview = models.TextField(blank=True)
    sections = models.JSONField(default=list, blank=True, help_text='[{"title": "", "description": ""}]')

    class Meta(PublishableModel.Meta):
        verbose_name_plural = "case studies"

    def __str__(self) -> str:
        return self.title
