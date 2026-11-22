from __future__ import annotations

from django.contrib.auth import password_validation
from rest_framework import serializers

from apps.core.permissions import role_of

from .models import Role, User


class MeSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "first_name", "last_name", "role", "permissions", "last_login"]

    def get_role(self, obj) -> str:
        return role_of(obj) or ""

    def get_permissions(self, obj) -> dict:
        role = role_of(obj)
        admin = role in {Role.SUPER_ADMIN, Role.ADMIN}
        return {
            "publish": admin,
            "delete": admin,
            "submissions": admin,
            "settings": admin,
            "users": role == Role.SUPER_ADMIN,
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
    password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)

    class Meta:
        model = User
        fields = ["id", "email", "first_name", "last_name", "role", "is_active", "password", "last_login", "date_joined"]
        read_only_fields = ["last_login", "date_joined"]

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
