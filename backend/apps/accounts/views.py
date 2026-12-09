from __future__ import annotations

from django.conf import settings
from django.contrib.auth import authenticate, login, logout, password_validation, update_session_auth_hash
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.utils.decorators import method_decorator
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.core.access import STAFF_ROLES, ResourcePermission, catalogue, role_of
from apps.core.permissions import IsCmsUser, is_cms_user
from apps.core.throttles import LoginThrottle, PasswordResetThrottle
from apps.mailer import service as mailer

from .models import Role, User
from .serializers import (
    LoginSerializer,
    MeSerializer,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    UserAdminSerializer,
)


@method_decorator(ensure_csrf_cookie, name="get")
class CsrfView(APIView):
    """Sets the CSRF cookie so the SPA can send X-CSRFToken."""

    permission_classes = [AllowAny]

    @extend_schema(responses={204: None})
    def get(self, request):
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(csrf_protect, name="post")
class LoginView(APIView):
    """Session login. CSRF is enforced (fetch /auth/csrf/ first) to prevent login CSRF."""

    permission_classes = [AllowAny]
    throttle_classes = [LoginThrottle]

    @extend_schema(request=LoginSerializer, responses=MeSerializer)
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower()
        user = authenticate(request, username=email, password=serializer.validated_data["password"])
        if user is None or not is_cms_user(user):
            record(request, AuditLog.Action.LOGIN_FAILED, "auth", email=email)
            return Response(
                {"error": {"message": "Invalid email or password.", "code": "invalid_credentials"}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        login(request, user)
        record(request, AuditLog.Action.LOGIN, "auth", user, actor=user)
        return Response(MeSerializer(user).data)


class LogoutView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        if request.user.is_authenticated:
            record(request, AuditLog.Action.LOGOUT, "auth", request.user)
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = [IsCmsUser]

    @extend_schema(responses=MeSerializer)
    def get(self, request):
        return Response(MeSerializer(request.user).data)


class PasswordChangeView(APIView):
    permission_classes = [IsCmsUser]

    @extend_schema(request=PasswordChangeSerializer, responses={204: None})
    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
        try:
            serializer.is_valid(raise_exception=True)
        except DjangoValidationError as exc:
            raise ValidationError({"new_password": exc.messages}) from exc
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save()
        update_session_auth_hash(request, request.user)
        record(request, AuditLog.Action.PASSWORD_CHANGE, "auth", request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetRequestView(APIView):
    """Always responds 202 so the endpoint cannot be used to enumerate accounts."""

    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetThrottle]

    @extend_schema(request=PasswordResetRequestSerializer, responses={202: None})
    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=serializer.validated_data["email"], is_active=True).first()
        if user is not None and is_cms_user(user):
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            link = f"{settings.SITE_URL}/admin/reset-password?uid={uid}&token={token}"
            mailer.send(
                kind="staff_password_reset", to=user.email, subject="Reset your Tavqen CMS password", template="mailer/password_reset",
                context={"email": user.email, "link": link, "expiry_hours": max(1, settings.PASSWORD_RESET_TIMEOUT // 3600)},
                related=user,
            )
            if not settings.EMAIL_ENABLED and settings.DEBUG:
                # Development aid only - never logged in production.
                import logging

                logging.getLogger(__name__).warning("Password reset link (dev only): %s", link)
        return Response({"ok": True}, status=status.HTTP_202_ACCEPTED)


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetThrottle]

    @extend_schema(request=PasswordResetConfirmSerializer, responses={204: None})
    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(data["uid"])))
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            user = None
        if user is None or not default_token_generator.check_token(user, data["token"]):
            raise ValidationError({"token": ["This reset link is invalid or has expired."]})
        try:
            password_validation.validate_password(data["new_password"], user)
        except DjangoValidationError as exc:
            raise ValidationError({"new_password": exc.messages}) from exc
        user.set_password(data["new_password"])
        user.save()
        record(request, AuditLog.Action.PASSWORD_RESET, "auth", user, actor=user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class UserAdminViewSet(viewsets.ModelViewSet):
    """Internal staff accounts, roles and individual permissions.

    Requires ``users.manage`` (SUPER_ADMIN and ADMIN; never grantable). Only a super
    administrator can create, change or delete a super administrator. Nobody can change
    their own role, permissions or active status.
    """

    # Client Portal accounts are managed in Client Management, never here.
    queryset = User.objects.exclude(role=Role.CLIENT)
    serializer_class = UserAdminSerializer
    permission_classes = [ResourcePermission]
    permission_resource = "users"
    permission_actions = {"catalogue": "manage", "list": "manage", "retrieve": "manage", "create": "manage",
                          "update": "manage", "partial_update": "manage", "destroy": "manage"}
    search_fields = ["email", "first_name", "last_name"]
    filterset_fields = ["role", "is_active"]

    @extend_schema(responses=inline_serializer("PermissionCatalogue", {"categories": drf_serializers.ListField()}))
    @action(detail=False, methods=["get"])
    def catalogue(self, request):
        """Every permission, grouped by sidebar category, with each role's defaults."""
        return Response({**catalogue(), "roles": [{"value": r.value, "label": r.label} for r in Role if r in STAFF_ROLES]})

    def perform_create(self, serializer):
        user = serializer.save()
        record(self.request, AuditLog.Action.CREATE, "users", user, {"role": user.role, "extra_permissions": user.extra_permissions})

    def perform_update(self, serializer):
        before_role, before = serializer.instance.role, set(serializer.instance.extra_permissions or [])
        user = serializer.save()
        changes = {k: str(v) for k, v in serializer.validated_data.items() if k not in {"password", "extra_permissions"}}
        if "password" in serializer.validated_data:
            changes["password"] = "changed"
        after = set(user.extra_permissions or [])
        if after != before:
            changes.update({"event": "permissions_changed", "granted": sorted(after - before), "revoked": sorted(before - after)})
        if user.role != before_role:
            changes["role"] = [before_role, user.role]
        record(self.request, AuditLog.Action.UPDATE, "users", user, changes)

    def perform_destroy(self, instance):
        if instance.pk == self.request.user.pk:
            raise ValidationError("You cannot delete your own account.")
        if (instance.is_superuser or instance.role == Role.SUPER_ADMIN) and role_of(self.request.user) != Role.SUPER_ADMIN:
            raise PermissionDenied("Only a super administrator can delete a super administrator account.")
        record(self.request, AuditLog.Action.DELETE, "users", instance)
        instance.delete()
