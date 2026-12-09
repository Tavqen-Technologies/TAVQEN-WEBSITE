from __future__ import annotations

from pathlib import Path

from django.conf import settings
from rest_framework import serializers

from apps.core.models import PublicationStatus
from apps.core.serializers import ModelCleanMixin

from .models import JobApplication, JobOpening

RESUME_TYPES = {
    ".pdf": ({"application/pdf"}, [b"%PDF-"]),
    ".doc": ({"application/msword"}, [b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"]),
    ".docx": (
        {"application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip"},
        [b"PK\x03\x04"],
    ),
}


class JobOpeningListSerializer(serializers.ModelSerializer):
    employment_type_label = serializers.CharField(source="get_employment_type_display", read_only=True)
    workplace_label = serializers.CharField(source="get_workplace_display", read_only=True)

    class Meta:
        model = JobOpening
        fields = [
            "id", "slug", "title", "department", "location", "employment_type", "employment_type_label",
            "workplace", "workplace_label", "summary", "closes_on", "published_at", "code", "experience",
            "compensation", "tech_stack",
        ]


class JobOpeningDetailSerializer(JobOpeningListSerializer):
    class Meta(JobOpeningListSerializer.Meta):
        fields = JobOpeningListSerializer.Meta.fields + [
            "description", "responsibilities", "requirements", "nice_to_have", "seo_title",
            "seo_description", "status",
        ]


class JobOpeningAdminSerializer(ModelCleanMixin, serializers.ModelSerializer):
    application_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = JobOpening
        fields = [
            "id", "title", "slug", "department", "location", "employment_type", "workplace", "summary",
            "description", "responsibilities", "requirements", "nice_to_have", "closes_on", "code", "experience",
            "compensation", "tech_stack", "status",
            "display_order", "published_at", "seo_title", "seo_description", "application_count",
            "created_at", "updated_at",
        ]
        read_only_fields = ["published_at", "created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}


class JobApplicationCreateSerializer(serializers.ModelSerializer):
    """Public application form. ``website`` is a honeypot that must stay empty."""

    opening = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=JobOpening.objects.filter(status=PublicationStatus.PUBLISHED),
        required=False,
        allow_null=True,
    )
    position = serializers.CharField(max_length=160, required=False, allow_blank=True)
    website = serializers.CharField(required=False, allow_blank=True, write_only=True)
    consent = serializers.BooleanField(write_only=True)

    class Meta:
        model = JobApplication
        fields = [
            "opening", "position", "name", "email", "phone", "resume", "portfolio_url",
            "linkedin_url", "cover_message", "website", "consent",
        ]
        extra_kwargs = {
            "name": {"min_length": 2},
            "cover_message": {"min_length": 20, "max_length": 5000},
        }

    def validate_consent(self, value):
        if not value:
            raise serializers.ValidationError("Please confirm we may process your application.")
        return value

    def validate_resume(self, upload):
        ext = Path(upload.name or "").suffix.lower()
        if ext not in RESUME_TYPES:
            raise serializers.ValidationError("Upload your résumé as a PDF, DOC or DOCX file.")
        if upload.size > settings.RESUME_MAX_BYTES:
            raise serializers.ValidationError(
                f"Résumé must be smaller than {settings.RESUME_MAX_BYTES // (1024 * 1024)} MB."
            )
        mimes, signatures = RESUME_TYPES[ext]
        declared = (getattr(upload, "content_type", "") or "").lower()
        if declared and declared not in mimes and declared != "application/octet-stream":
            raise serializers.ValidationError("The file type does not match its extension.")
        upload.seek(0)
        head = upload.read(8)
        upload.seek(0)
        if not any(head.startswith(sig) for sig in signatures):
            raise serializers.ValidationError("The file content does not look like a valid document.")
        return upload

    def validate_phone(self, value):
        cleaned = value.strip()
        if cleaned and not all(c.isdigit() or c in "+-() ." for c in cleaned):
            raise serializers.ValidationError("Enter a valid phone number.")
        return cleaned

    def validate_linkedin_url(self, value):
        if value and "linkedin.com" not in value.lower():
            raise serializers.ValidationError("Enter a LinkedIn profile URL.")
        return value

    def validate(self, attrs):
        opening = attrs.get("opening")
        if opening is not None:
            attrs["position"] = opening.title
        elif not attrs.get("position", "").strip():
            attrs["position"] = "General application"
        return attrs


class JobApplicationAdminSerializer(serializers.ModelSerializer):
    opening_title = serializers.CharField(source="opening.title", read_only=True, default="")
    has_resume = serializers.SerializerMethodField()

    class Meta:
        model = JobApplication
        fields = [
            "id", "opening", "opening_title", "position", "name", "email", "phone", "has_resume",
            "resume_original_name", "portfolio_url", "linkedin_url", "cover_message", "status",
            "internal_notes", "ip_address", "created_at", "updated_at",
        ]
        read_only_fields = [f for f in fields if f not in {"status", "internal_notes"}]

    def get_has_resume(self, obj) -> bool:
        return bool(obj.resume)
