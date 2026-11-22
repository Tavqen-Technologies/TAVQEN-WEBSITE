"""Role-based permissions enforced server-side for the CMS API.

  SUPER_ADMIN - everything, including user management.
  ADMIN       - all content, submissions, settings; no user management.
  EDITOR      - create/edit content as drafts; cannot publish, delete,
                view submissions, or change settings / users.
"""

from __future__ import annotations

from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.accounts.models import Role

ADMIN_ROLES = {Role.SUPER_ADMIN, Role.ADMIN}
CMS_ROLES = {Role.SUPER_ADMIN, Role.ADMIN, Role.EDITOR}


def role_of(user) -> str | None:
    if not user or not user.is_authenticated or not user.is_active:
        return None
    if user.is_superuser:
        return Role.SUPER_ADMIN
    return user.role


def is_cms_user(user) -> bool:
    return role_of(user) in CMS_ROLES


def can_publish(user) -> bool:
    return role_of(user) in ADMIN_ROLES


class IsCmsUser(BasePermission):
    message = "CMS access required."

    def has_permission(self, request, view):
        return is_cms_user(request.user)


class IsAdminRole(BasePermission):
    message = "Administrator role required."

    def has_permission(self, request, view):
        return role_of(request.user) in ADMIN_ROLES


class IsSuperAdmin(BasePermission):
    message = "Super administrator role required."

    def has_permission(self, request, view):
        return role_of(request.user) == Role.SUPER_ADMIN


class ContentPermission(BasePermission):
    """Editors may read, create and update; only admins may delete."""

    message = "Your role does not allow this action."

    def has_permission(self, request, view):
        role = role_of(request.user)
        if role in ADMIN_ROLES:
            return True
        if role == Role.EDITOR:
            return request.method in SAFE_METHODS or request.method in {"POST", "PUT", "PATCH"}
        return False


class AdminWriteEditorRead(BasePermission):
    """Editors may read; admins may write (settings, navigation, SEO, legal)."""

    message = "Administrator role required to change this."

    def has_permission(self, request, view):
        role = role_of(request.user)
        if role in ADMIN_ROLES:
            return True
        return role == Role.EDITOR and request.method in SAFE_METHODS
