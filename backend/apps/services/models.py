from __future__ import annotations

from django.db import models

from apps.core.models import PublishableModel, SeoFieldsMixin, SluggedMixin
from apps.core.validators import validate_feature_list, validate_step_list, validate_string_list, validate_value_label_list
from apps.media_library.models import MediaAsset
from apps.projects.models import Project


class Service(SluggedMixin, PublishableModel, SeoFieldsMixin):
    ICONS = [
        ("web", "Web"), ("mobile", "Mobile"), ("software", "Software"), ("game", "Game"),
        ("design", "Design"), ("api", "Backend / API"), ("cloud", "Cloud"), ("product", "Product"),
        ("ai", "AI & automation"),
    ]
    # Code-drawn illustration shown on service pages (no image needed).
    VISUALS = [
        ("", "None"), ("mobile", "Mobile app"), ("web", "Website"), ("ai", "AI workflow"),
        ("software", "Custom software"), ("game", "Game"),
    ]

    title = models.CharField(max_length=120)
    summary = models.CharField(max_length=300, blank=True)
    description = models.TextField(blank=True)
    icon = models.CharField(max_length=20, choices=ICONS, default="software")
    image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    technologies = models.JSONField(default=list, blank=True, validators=[validate_string_list])
    deliverables = models.JSONField(default=list, blank=True, validators=[validate_feature_list])
    related_projects = models.ManyToManyField(Project, blank=True, related_name="services")

    # Service detail page (/what-we-build/<slug>). All optional: empty fields are not shown.
    short_title = models.CharField(max_length=60, blank=True, help_text="Short name for tabs and switchers.")
    badge = models.CharField(max_length=60, blank=True, help_text="Category label, e.g. Mobile Development.")
    tagline = models.CharField(max_length=160, blank=True)
    overview = models.TextField(blank=True, help_text="Intro on the service page (falls back to the description).")
    challenge = models.TextField(blank=True)
    solution = models.TextField(blank=True)
    timeline = models.CharField(max_length=40, blank=True, help_text="Typical duration, e.g. 4-12 Weeks. Only if accurate.")
    engagement_model = models.CharField(max_length=120, blank=True)
    cta_label = models.CharField(max_length=60, blank=True, help_text="Button text, e.g. Start a mobile project.")
    features = models.JSONField(default=list, blank=True, validators=[validate_string_list], help_text="Short bullet points for cards.")
    metrics = models.JSONField(default=list, blank=True, validators=[validate_value_label_list])
    process = models.JSONField(default=list, blank=True, validators=[validate_step_list])
    visual_type = models.CharField(max_length=12, choices=VISUALS, default="", blank=True)
    related_services = models.ManyToManyField("self", blank=True, symmetrical=False, related_name="+")

    class Meta(PublishableModel.Meta):
        pass

    def __str__(self) -> str:
        return self.title
