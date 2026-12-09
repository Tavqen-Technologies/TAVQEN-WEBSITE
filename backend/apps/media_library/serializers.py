from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import MediaAsset
from .processing import validate_and_optimize


class MediaPublicSerializer(serializers.ModelSerializer):
    """Compact representation embedded in public content."""

    url = serializers.SerializerMethodField()

    class Meta:
        model = MediaAsset
        fields = ["id", "url", "alt_text", "caption", "width", "height"]

    def get_url(self, obj) -> str:
        return obj.file.url if obj.file else ""

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if instance.is_decorative:
            data["alt_text"] = ""  # decorative images are intentionally silent for screen readers
        return data


class MediaAdminSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    file = serializers.ImageField(write_only=True, required=False)
    # Number of places the image is used; only computed for list responses (see the viewset).
    usage_count = serializers.SerializerMethodField()

    class Meta:
        model = MediaAsset
        fields = [
            "id", "url", "file", "title", "alt_text", "is_decorative", "caption", "category", "original_filename",
            "mime_type", "size_bytes", "width", "height", "usage_count", "created_at", "updated_at",
        ]
        read_only_fields = ["original_filename", "mime_type", "size_bytes", "width", "height", "created_at", "updated_at"]

    def get_url(self, obj) -> str:
        return obj.file.url if obj.file else ""

    def get_usage_count(self, obj) -> int | None:
        usage = self.context.get("media_usage")
        return None if usage is None else len(usage.get(obj.pk, []))

    def validate_file(self, upload):
        try:
            processed, mime = validate_and_optimize(upload)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        self._mime = mime
        self._original_name = upload.name[:255]
        return processed

    def validate(self, attrs):
        if self.instance is None and "file" not in attrs:
            raise serializers.ValidationError({"file": ["An image file is required."]})
        return attrs

    def _apply_file_meta(self, validated):
        if "file" in validated:
            validated["mime_type"] = getattr(self, "_mime", "")
            validated["original_filename"] = getattr(self, "_original_name", "")
            validated["size_bytes"] = validated["file"].size
            if not validated.get("title") and not (self.instance and self.instance.title):
                validated["title"] = validated["original_filename"].rsplit(".", 1)[0][:160]
        return validated

    def create(self, validated_data):
        return super().create(self._apply_file_meta(validated_data))

    def update(self, instance, validated_data):
        old_name = instance.file.name if "file" in validated_data else None
        obj = super().update(instance, self._apply_file_meta(validated_data))
        if old_name and old_name != obj.file.name:
            obj.file.storage.delete(old_name)  # image replacement
        return obj


class MediaField(serializers.PrimaryKeyRelatedField):
    """Writable FK to a MediaAsset that renders the full public representation."""

    def __init__(self, **kwargs):
        if not kwargs.get("read_only"):
            kwargs.setdefault("queryset", MediaAsset.objects.all())
            kwargs.setdefault("allow_null", True)
            kwargs.setdefault("required", False)
        super().__init__(**kwargs)

    def use_pk_only_optimization(self):
        return False

    def to_representation(self, value):
        return MediaPublicSerializer(value, context=self.context).data

    def get_attribute(self, instance):
        # Return the related object itself (or None) for full representation.
        try:
            return super().get_attribute(instance)
        except AttributeError:
            return None
