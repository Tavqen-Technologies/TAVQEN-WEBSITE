from __future__ import annotations

from django.db import models

from apps.core.models import PublishableModel, SeoFieldsMixin, SluggedMixin
from apps.core.validators import validate_feature_list, validate_string_list
from apps.media_library.models import MediaAsset
from apps.projects.models import Project


class Service(SluggedMixin, PublishableModel, SeoFieldsMixin):
    ICONS = [
        ("web", "Web"), ("mobile", "Mobile"), ("software", "Software"), ("game", "Game"),
        ("design", "Design"), ("api", "Backend / API"), ("cloud", "Cloud"), ("product", "Product"),
    ]

    title = models.CharField(max_length=120)
    summary = models.CharField(max_length=300, blank=True)
    description = models.TextField(blank=True)
    icon = models.CharField(max_length=20, choices=ICONS, default="software")
    image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    technologies = models.JSONField(default=list, blank=True, validators=[validate_string_list])
    deliverables = models.JSONField(default=list, blank=True, validators=[validate_feature_list])
    related_projects = models.ManyToManyField(Project, blank=True, related_name="services")

    class Meta(PublishableModel.Meta):
        pass

    def __str__(self) -> str:
        return self.title
