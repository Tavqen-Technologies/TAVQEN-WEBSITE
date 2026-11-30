"""SEO permissions, mapped onto the team permission service (apps.core.access).

  seo.view             read every SEO screen
  seo.edit             edit page metadata (working copy) and image alt text; submit
                       changes for review; preview imports
  seo.publish          approve and publish SEO, technical page fields, run audits,
                       manage issues, redirects, bulk import, performance imports
  seo.export           bulk CSV export
  seo.manage_settings  global SEO settings, robots.txt, sitemap settings, integrations

Defaults: EDITOR view/edit/export (unchanged); CONTENT_TEAM view/edit; SEO_TEAM all;
SUPER_ADMIN / ADMIN all. Anyone may receive individual grants.
"""

from __future__ import annotations

from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.core.access import has_perm, is_staff_user


def can_seo_publish(user) -> bool:
    return has_perm(user, "seo.publish")


def can_seo_admin(user) -> bool:
    return has_perm(user, "seo.manage_settings")


class _SeoPermission(BasePermission):
    write_action = "edit"
    read_action = "view"

    def has_permission(self, request, view):
        if not is_staff_user(request.user):
            return False
        action = self.read_action if request.method in SAFE_METHODS else self.write_action
        return has_perm(request.user, f"seo.{action}")


class SeoRead(_SeoPermission):
    """Read with seo.view; writes (metadata working copy, alt text, previews) need seo.edit."""

    message = "You do not have access to the SEO workspace."


class SeoPublisherWrite(_SeoPermission):
    message = "SEO publishing permission is required to make this change."
    write_action = "publish"


class SeoSuperAdminWrite(_SeoPermission):
    message = "Permission to manage SEO settings is required to change this."
    write_action = "manage_settings"


class SeoExport(_SeoPermission):
    message = "SEO export permission is required."
    read_action = "export"
