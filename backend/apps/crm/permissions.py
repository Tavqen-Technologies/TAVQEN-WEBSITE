"""CRM and proposal access, decided by the team permission service (apps.core.access).

  leads.*               leads, follow-ups, activities, assignment, sales overview
  proposals.*           proposals (approve = internal sign-off; send = client links)
  proposal_templates.*  reusable proposal content
  proposal_settings.manage_settings   defaults and tax rates

SUPER_ADMIN / ADMIN hold all of these; SALES_TEAM holds them by default except
``proposals.approve`` (a manager can be granted it). EDITOR and CLIENT have none.
"""

from __future__ import annotations

from apps.core.access import ResourcePermission, has_perm


def is_crm_staff(user) -> bool:
    """Any access to lead management or proposals."""
    return has_perm(user, "leads.view", "proposals.view")


class IsCrmStaff(ResourcePermission):
    """Kept for compatibility: identical to ResourcePermission (each CRM view declares its resource)."""
