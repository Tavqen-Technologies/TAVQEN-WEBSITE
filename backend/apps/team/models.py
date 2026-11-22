from __future__ import annotations

from django.db import models

from apps.core.models import PublishableModel, SluggedMixin
from apps.core.validators import validate_link_list, validate_string_list
from apps.media_library.models import MediaAsset


class TeamMember(SluggedMixin, PublishableModel):
    slug_source = "name"
    name = models.CharField(max_length=120)
    position = models.CharField(max_length=120)
    biography = models.TextField(blank=True)
    photo = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    skills = models.JSONField(default=list, blank=True, validators=[validate_string_list])
    social_links = models.JSONField(default=list, blank=True, validators=[validate_link_list])
    is_founder = models.BooleanField(default=False, db_index=True)

    class Meta(PublishableModel.Meta):
        pass

    def __str__(self) -> str:
        return self.name
