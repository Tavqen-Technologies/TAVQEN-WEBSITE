from __future__ import annotations

from django.contrib.auth import password_validation
from rest_framework import serializers

from apps.core.access import FULL_ACCESS_ROLES, GRANTABLE, STAFF_ROLES, effective_permissions, has_perm, role_defaults, role_of

from .models import Role, User


class MeSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    role_label = serializers.SerializerMethodField()
    grants = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "first_name", "last_name", "role", "role_label", "grants", "permissions", "last_login"]

    def get_role(self, obj) -> str:
        return role_of(obj) or ""

    def get_role_label(self, obj) -> str:
        role = role_of(obj)
        return Role(role).label if role else ""

    def get_grants(self, obj) -> list[str]:
        """Effective permissions ("resource.action"): what the UI may offer. The server
        enforces the same list on every request."""
        return sorted(effective_permissions(obj))

    def get_permissions(self, obj) -> dict:
        # Coarse flags kept for API compatibility; derived from the effective permissions.
        full = role_of(obj) in FULL_ACCESS_ROLES
        return {
            "publish": full,
            "delete": full,
            "submissions": has_perm(obj, "inquiries.view"),
            "settings": has_perm(obj, "site_settings.manage_settings"),
            "users": has_perm(obj, "users.manage"),
            "seo_publish": has_perm(obj, "seo.publish"),
            "seo_admin": has_perm(obj, "seo.manage_settings"),
            "clients": any(p.startswith("client_") for p in effective_permissions(obj)),
            "crm": has_perm(obj, "leads.view", "proposals.view"),
        }


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(trim_whitespace=False, write_only=True)


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False)

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError({"current_password": ["Your current password is incorrect."]})
        password_validation.validate_password(attrs["new_password"], user)
        return attrs


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(trim_whitespace=False)


class UserAdminSerializer(serializers.ModelSerializer):
    """Internal staff accounts: role (team), individual grants and status."""

    password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)
    extra_permissions = serializers.ListField(child=serializers.CharField(max_length=64), required=False, max_length=len(GRANTABLE))
    role_label = serializers.CharField(source="get_role_display", read_only=True)
    effective_permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "first_name", "last_name", "role", "role_label", "is_active", "extra_permissions",
                  "effective_permissions", "password", "last_login", "date_joined"]
        read_only_fields = ["last_login", "date_joined"]

    def _actor_role(self):
        request = self.context.get("request")
        return role_of(request.user) if request else None

    def get_effective_permissions(self, obj) -> list[str]:
        # What the account holds while active (shown even if it is currently deactivated).
        role = Role.SUPER_ADMIN if obj.is_superuser else obj.role
        if role not in STAFF_ROLES:
            return []
        perms = set(role_defaults(role))
        if role not in FULL_ACCESS_ROLES:
            perms |= set(obj.extra_permissions or []) & GRANTABLE
        return sorted(perms)

    def validate_role(self, value):
        # Staff accounts only; client accounts are created by accepting a Client Portal invitation.
        if value not in STAFF_ROLES:
            raise serializers.ValidationError("Client portal accounts are managed in Client Management.")
        if value == Role.SUPER_ADMIN and self._actor_role() != Role.SUPER_ADMIN:
            raise serializers.ValidationError("Only a super administrator can assign the super admin role.")
        return value

    def validate_extra_permissions(self, value):
        unknown = sorted(set(value) - GRANTABLE)
        if unknown:
            raise serializers.ValidationError(f"These permissions cannot be granted: {', '.join(unknown)}.")
        return sorted(set(value))

    def validate(self, attrs):
        password = attrs.get("password")
        if self.instance is None and not password:
            raise serializers.ValidationError({"password": ["Set an initial password."]})
        if password:
            candidate = self.instance or User(email=attrs.get("email", ""))
            try:
                password_validation.validate_password(password, candidate)
            except Exception as exc:  # django ValidationError
                raise serializers.ValidationError({"password": list(getattr(exc, "messages", [str(exc)]))}) from exc
        request = self.context.get("request")
        if self.instance is not None and request and self.instance.pk == request.user.pk:
            if attrs.get("role", self.instance.role) != self.instance.role or attrs.get("is_active") is False:
                raise serializers.ValidationError("You cannot change your own role or deactivate yourself.")
            if "extra_permissions" in attrs and attrs["extra_permissions"] != sorted(self.instance.extra_permissions or []):
                raise serializers.ValidationError("You cannot change your own permissions.")
        if self.instance is not None and (self.instance.is_superuser or self.instance.role == Role.SUPER_ADMIN) \
                and self._actor_role() != Role.SUPER_ADMIN:
            raise serializers.ValidationError("Only a super administrator can change a super administrator account.")
        role = attrs.get("role", getattr(self.instance, "role", None))
        if role in FULL_ACCESS_ROLES:
            attrs["extra_permissions"] = []  # full access already; keeps the record clean
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        if password:
            instance.set_password(password)
        if instance.role != Role.SUPER_ADMIN:
            instance.is_superuser = False
        instance.save()
        return instance
