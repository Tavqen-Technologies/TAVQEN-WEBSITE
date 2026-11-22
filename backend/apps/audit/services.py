from __future__ import annotations

from apps.core.utils import client_ip

from .models import AuditLog


def record(request, action: str, resource: str = "", obj=None, changes: dict | None = None, actor=None, email: str = ""):
    user = actor if actor is not None else getattr(request, "user", None)
    if user is not None and not getattr(user, "is_authenticated", False):
        user = None
    AuditLog.objects.create(
        actor=user,
        actor_email=(user.email if user else email)[:254],
        action=action,
        resource=resource,
        object_id=str(getattr(obj, "pk", "") or ""),
        object_repr=str(obj)[:200] if obj is not None else "",
        changes=changes or {},
        ip_address=client_ip(request) if request is not None else None,
    )
