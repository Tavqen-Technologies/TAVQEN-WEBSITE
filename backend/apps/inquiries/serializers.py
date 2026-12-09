from rest_framework import serializers

from .models import ProjectInquiry


class InquiryCreateSerializer(serializers.ModelSerializer):
    website = serializers.CharField(required=False, allow_blank=True, write_only=True)  # honeypot
    # Optional CRM hint ("product" / "service"). Not stored on the inquiry; unknown
    # values are ignored (the lead source falls back to the website contact form)
    # so a bad value can never cause a genuine inquiry to be rejected.
    source_context = serializers.CharField(required=False, allow_blank=True, write_only=True, trim_whitespace=True)
    # Multiple services (ProjectType values, e.g. ["web", "ai"]). The first becomes project_type.
    services = serializers.ListField(
        child=serializers.ChoiceField(choices=ProjectInquiry.ProjectType.choices), required=False, max_length=10
    )

    class Meta:
        model = ProjectInquiry
        fields = [
            "inquiry_type", "name", "email", "phone", "company", "project_type", "services", "description",
            "budget_range", "timeline", "reference_url", "preferred_contact", "website", "source_context",
        ]
        extra_kwargs = {
            "name": {"min_length": 2},
            "description": {"min_length": 20, "max_length": 5000},
        }

    def validate_phone(self, value):
        cleaned = value.strip()
        if cleaned and not all(c.isdigit() or c in "+-() ." for c in cleaned):
            raise serializers.ValidationError("Enter a valid phone number.")
        return cleaned

    def validate(self, attrs):
        services = list(dict.fromkeys(attrs.get("services") or []))  # unique, keep order
        if attrs.get("project_type") and attrs["project_type"] not in services:
            services.insert(0, attrs["project_type"])
        attrs["services"] = services
        if services and not attrs.get("project_type"):
            attrs["project_type"] = services[0]
        if attrs.get("inquiry_type", ProjectInquiry.InquiryType.PROJECT) == ProjectInquiry.InquiryType.PROJECT:
            if not attrs.get("project_type"):
                raise serializers.ValidationError({"services": ["Select at least one service."], "project_type": ["Select the type of project."]})
        if attrs.get("preferred_contact") == ProjectInquiry.ContactMethod.PHONE and not attrs.get("phone"):
            raise serializers.ValidationError({"phone": ["Add a phone number so we can call you."]})
        return attrs


class InquiryAdminSerializer(serializers.ModelSerializer):
    inquiry_type_label = serializers.CharField(source="get_inquiry_type_display", read_only=True)
    project_type_label = serializers.CharField(source="get_project_type_display", read_only=True)
    services_labels = serializers.SerializerMethodField()

    def get_services_labels(self, obj) -> list[str]:
        labels = dict(ProjectInquiry.ProjectType.choices)
        return [labels.get(s, s) for s in (obj.services or [])]

    class Meta:
        model = ProjectInquiry
        fields = [
            "id", "inquiry_type", "inquiry_type_label", "name", "email", "phone", "company",
            "project_type", "project_type_label", "services", "services_labels", "description", "budget_range", "timeline",
            "reference_url", "preferred_contact", "status", "internal_notes", "ip_address",
            "created_at", "updated_at",
        ]
        read_only_fields = [f for f in fields if f not in {"status", "internal_notes"}]
