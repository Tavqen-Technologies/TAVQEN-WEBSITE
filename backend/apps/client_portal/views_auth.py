"""Client Portal authentication: login, logout, session, organization switch,
password change/reset and invitation acceptance.

Uses the existing Django session + CSRF setup (same as the CMS). Client
accounts are role CLIENT and are refused by every CMS endpoint; CMS accounts
are refused here.
"""

from __future__ import annotations

import logging

from django.conf import settings
from django.contrib.auth import authenticate, login, logout, password_validation, update_session_auth_hash
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.decorators import method_decorator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import csrf_protect
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User

from . import services
from .models import ClientMembership, ClientNotification
from .permissions import SESSION_ORG_KEY, IsClientMember, active_memberships, capabilities, is_client_user, resolve_membership
from .serializers import ClientOrganizationSerializer
from .throttles import ClientInvitationThrottle, ClientLoginThrottle, ClientPasswordResetThrottle

logger = logging.getLogger(__name__)
GENERIC_LOGIN_ERROR = {"error": {"message": "Invalid email or password.", "code": "invalid_credentials"}}


def me_payload(request, membership: ClientMembership) -> dict:
    user = request.user
    caps = sorted(capabilities(membership))
    return {
        "user": {"id": user.pk, "email": user.email, "first_name": user.first_name, "last_name": user.last_name, "last_login": user.last_login},
        "membership": {
            "id": membership.pk, "role": membership.role, "role_label": membership.get_role_display(),
            "job_title": membership.job_title, "capabilities": caps,
        },
        "organization": ClientOrganizationSerializer(membership.organization).data,
        "organizations": [
            {"id": m.organization_id, "name": m.organization.organization_name, "role_label": m.get_role_display()}
            for m in active_memberships(user).order_by("organization__organization_name")
        ],
        "unread_notifications": ClientNotification.objects.filter(
            user=user, organization=membership.organization, read_at__isnull=True
        ).count(),
    }


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(trim_whitespace=False, max_length=256)


@method_decorator(csrf_protect, name="post")
class ClientLoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ClientLoginThrottle]

    def post(self, request):
        s = LoginSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        email = s.validated_data["email"].lower()
        user = authenticate(request, username=email, password=s.validated_data["password"])
        if user is None or not is_client_user(user):
            services.record_failed_login(request, email)
            return Response(GENERIC_LOGIN_ERROR, status=status.HTTP_400_BAD_REQUEST)
        if not active_memberships(user).exists():
            # The password was right, so it is safe to say the access is not active.
            services.record_failed_login(request, email, reason="no active organization")
            return Response(
                {"error": {"message": "Your client portal access is not active. Please contact Tavqen Technology.", "code": "access_inactive"}},
                status=status.HTTP_403_FORBIDDEN,
            )
        login(request, user)
        request.session.pop(SESSION_ORG_KEY, None)
        membership = resolve_membership(request)
        services.audit(request, "login", "client-auth", user, actor=user)
        return Response(me_payload(request, membership))


class ClientLogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if is_client_user(request.user):
            services.audit(request, "logout", "client-auth", request.user)
            logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClientMeView(APIView):
    permission_classes = [IsClientMember]

    def get(self, request):
        return Response(me_payload(request, resolve_membership(request)))


class SwitchOrganizationView(APIView):
    permission_classes = [IsClientMember]

    def post(self, request):
        org_id = request.data.get("organization_id")
        membership = active_memberships(request.user).filter(organization_id=org_id).first()
        if membership is None:
            raise ValidationError({"organization_id": "You do not have access to that organization."})
        request.session[SESSION_ORG_KEY] = membership.organization_id
        request._client_membership = membership
        return Response(me_payload(request, membership))


class ClientAccountView(APIView):
    """The signed-in client's own profile (name only; email is the login)."""

    permission_classes = [IsClientMember]

    def patch(self, request):
        user = request.user
        first = str(request.data.get("first_name", user.first_name)).strip()[:150]
        last = str(request.data.get("last_name", user.last_name)).strip()[:150]
        if not first:
            raise ValidationError({"first_name": "Enter your first name."})
        user.first_name, user.last_name = first, last
        user.save(update_fields=["first_name", "last_name"])
        m = resolve_membership(request)
        title = request.data.get("job_title")
        if title is not None:
            m.job_title = str(title).strip()[:120]
            m.save(update_fields=["job_title", "updated_at"])
        return Response(me_payload(request, m))


class ClientPasswordChangeView(APIView):
    permission_classes = [IsClientMember]

    def post(self, request):
        current = request.data.get("current_password", "")
        new = request.data.get("new_password", "")
        if not request.user.check_password(current):
            raise ValidationError({"current_password": "Your current password is incorrect."})
        try:
            password_validation.validate_password(new, request.user)
        except DjangoValidationError as exc:
            raise ValidationError({"new_password": exc.messages}) from exc
        request.user.set_password(new)
        request.user.save()
        update_session_auth_hash(request, request.user)
        services.audit(request, "password_change", "client-auth", request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClientPasswordResetRequestView(APIView):
    """Always 202, whether or not the address has an account."""

    permission_classes = [AllowAny]
    throttle_classes = [ClientPasswordResetThrottle]

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first() if email else None
        if user is not None and is_client_user(user) and active_memberships(user).exists():
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            link = services.portal_url(f"/client/reset-password?uid={uid}&token={token}")
            sent = services.send_templated_email(
                "Reset your Tavqen Client Portal password", "password_reset", {"email": user.email, "link": link}, [user.email]
            )
            if not sent and not settings.EMAIL_ENABLED and settings.DEBUG:
                logger.warning("Client password reset link (dev only, email not configured): %s", link)
        return Response({"ok": True}, status=status.HTTP_202_ACCEPTED)


class ClientPasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ClientPasswordResetThrottle]

    def post(self, request):
        uid, token, new = request.data.get("uid", ""), request.data.get("token", ""), request.data.get("new_password", "")
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(str(uid))))
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            user = None
        if user is None or not is_client_user(user) or not default_token_generator.check_token(user, str(token)):
            raise ValidationError({"token": "This reset link is invalid or has expired. Request a new one."})
        try:
            password_validation.validate_password(new, user)
        except DjangoValidationError as exc:
            raise ValidationError({"new_password": exc.messages}) from exc
        user.set_password(new)
        user.save()  # changes the password hash, which invalidates the token
        services.audit(request, "password_reset", "client-auth", user, actor=user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class InvitationVerifyView(APIView):
    """Check an invitation token before showing the registration form.
    POST so the token never ends up in server access logs as a query string."""

    permission_classes = [AllowAny]
    throttle_classes = [ClientInvitationThrottle]

    def post(self, request):
        inv = services.find_valid_invitation(str(request.data.get("token", "")))
        existing = User.objects.filter(email__iexact=inv.email).first()
        if existing is not None and not is_client_user(existing):
            raise ValidationError({"token": "This address belongs to a Tavqen staff account and cannot join the client portal."})
        return Response({
            "organization_name": inv.organization.organization_name,
            "email": inv.email,
            "role_label": inv.get_invited_role_display(),
            "expires_at": inv.expires_at,
            "has_account": existing is not None,
        })


@method_decorator(csrf_protect, name="post")
class InvitationAcceptView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ClientInvitationThrottle]

    def post(self, request):
        first = str(request.data.get("first_name", "")).strip()
        last = str(request.data.get("last_name", "")).strip()
        password = str(request.data.get("password", ""))
        token = str(request.data.get("token", ""))
        if not request.data.get("accept_terms"):
            raise ValidationError({"accept_terms": "Please confirm you are the person this invitation was sent to."})
        membership = services.accept_invitation(request=request, raw=token, first_name=first, last_name=last, password=password)
        login(request, membership.user, backend="django.contrib.auth.backends.ModelBackend")
        request.session[SESSION_ORG_KEY] = membership.organization_id
        request._client_membership = membership
        return Response(me_payload(request, membership), status=status.HTTP_201_CREATED)
