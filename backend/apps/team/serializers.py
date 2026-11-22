from rest_framework import serializers

from apps.core.serializers import ModelCleanMixin
from apps.media_library.serializers import MediaField

from .models import TeamMember


class TeamPublicSerializer(serializers.ModelSerializer):
    photo = MediaField(read_only=True)

    class Meta:
        model = TeamMember
        fields = ["id", "slug", "name", "position", "biography", "photo", "skills", "social_links", "is_founder"]


class TeamAdminSerializer(ModelCleanMixin, serializers.ModelSerializer):
    photo = MediaField()

    class Meta:
        model = TeamMember
        fields = [
            "id", "name", "slug", "position", "biography", "photo", "skills", "social_links",
            "is_founder", "status", "display_order", "published_at", "created_at", "updated_at",
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}
