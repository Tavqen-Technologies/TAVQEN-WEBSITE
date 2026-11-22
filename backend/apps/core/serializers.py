"""Serializer helpers shared by content apps."""

from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from apps.media_library.models import MediaAsset
from apps.media_library.serializers import MediaPublicSerializer


class GalleryItemSerializer(serializers.Serializer):
    media = serializers.PrimaryKeyRelatedField(queryset=MediaAsset.objects.all())
    caption = serializers.CharField(max_length=240, required=False, allow_blank=True, default="")


def gallery_representation(items, context) -> list[dict]:
    return [
        {"media": MediaPublicSerializer(i.media, context=context).data, "caption": i.caption}
        for i in items
    ]


def sync_gallery(manager, model, parent_field: str, parent, items: list[dict]) -> None:
    """Replace an ordered media gallery atomically."""
    with transaction.atomic():
        manager.all().delete()
        seen = set()
        rows = []
        for order, item in enumerate(items):
            media = item["media"]
            if media.pk in seen:
                continue
            seen.add(media.pk)
            rows.append(model(**{parent_field: parent, "media": media, "caption": item.get("caption", ""), "display_order": order}))
        model.objects.bulk_create(rows)


class ModelCleanMixin:
    """Run model field validators (e.g. JSON list validators) on writes."""

    def validate(self, attrs):
        attrs = super().validate(attrs)
        model = self.Meta.model
        errors = {}
        for name, value in attrs.items():
            try:
                field = model._meta.get_field(name)
            except Exception:
                continue
            if getattr(field, "many_to_many", False) or getattr(field, "is_relation", False):
                continue
            # Mirror Django's Model.clean_fields(): validators don't run on empty values.
            if value in field.empty_values:
                continue
            for validator in field.validators:
                try:
                    validator(value)
                except DjangoValidationError as exc:
                    errors.setdefault(name, []).extend(exc.messages)
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


class CategoryRefSerializer(serializers.Serializer):
    name = serializers.CharField()
    slug = serializers.CharField()
