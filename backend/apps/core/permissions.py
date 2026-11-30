"""Staff permission helpers for the CMS API.

All decisions are made by the team-based permission service in ``apps.core.access``
(role defaults + individual grants, enforced per resource and action). This module keeps
the long-standing helper names used across the apps.

  SUPER_ADMIN / ADMIN  every permission (ADMIN cannot manage super-admin accounts).
  EDITOR               original content role: drafts only, no delete/publish.
  *_TEAM               see apps.core.access.ROLE_DEFAULTS, plus individual grants.
  CLIENT               no staff access (Client Portal only).
"""

from __future__ import annotations

from rest_framework.permissions import BasePermission

from apps.accounts.models import Role

from .access import FULL_ACCESS_ROLES, STAFF_ROLES, ResourcePermission, StaffOnly, has_perm, is_staff_user, role_of

ADMIN_ROLES = set(FULL_ACCESS_ROLES)
CMS_ROLES = set(STAFF_ROLES)

__all__ = [
    "ADMIN_ROLES", "CMS_ROLES", "IsAdminRole", "IsCmsUser", "IsSuperAdmin", "ResourcePermission",
    "has_perm", "is_cms_user", "role_of",
]


def is_cms_user(user) -> bool:
    """Any internal staff account (never a Client Portal user)."""
    return is_staff_user(user)


IsCmsUser = StaffOnly


class IsAdminRole(BasePermission):
    message = "Administrator role required."

    def has_permission(self, request, view):
        return role_of(request.user) in ADMIN_ROLES


class IsSuperAdmin(BasePermission):
    message = "Super administrator role required."

    def has_permission(self, request, view):
        return role_of(request.user) == Role.SUPER_ADMIN
