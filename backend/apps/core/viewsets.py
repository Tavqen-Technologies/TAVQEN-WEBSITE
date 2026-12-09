"""Base viewsets shared by all CMS modules and public content endpoints."""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response

from apps.audit.models import AuditLog
from apps.audit.services import record

from .models import PublicationStatus
from .access import ResourcePermission, has_perm
from .permissions import is_cms_user


def _diff(serializer) -> dict:
    instance = serializer.instance
    changes = {}
    for key, value in serializer.validated_data.items():
        old = getattr(instance, key, None) if instance is not None else None
        if hasattr(old, "all"):  # related managers - just record that they changed
            changes[key] = "updated"
            continue
        if old != value:
            changes[key] = str(value)[:200] if not isinstance(value, (int, bool, type(None))) else value
    return changes


class CmsModelViewSet(viewsets.ModelViewSet):
    """
    CRUD for a CMS resource.

    * Access per ``permission_resource`` (apps.core.access): view / create / edit /
      delete; publish, unpublish and archive need ``<resource>.publish``.
    * Without ``<resource>.publish`` a user cannot change ``status`` to
      Published/Archived nor edit content that is already published.
    * Every write is recorded in the audit log.
    """

    permission_classes = [ResourcePermission]
    permission_resource = ""
    permission_actions = {"publish": "publish", "unpublish": "publish", "archive": "publish"}
    resource_name = ""
    has_publication = True

    def get_resource_name(self) -> str:
        return self.resource_name or self.queryset.model._meta.model_name

    def can_publish(self) -> bool:
        return has_perm(self.request.user, f"{self.permission_resource}.publish")

    # ---- publication guard -----------------------------------------------
    def _guard_publication(self, serializer):
        if not self.has_publication or self.can_publish():
            return
        new_status = serializer.validated_data.get("status")
        instance = serializer.instance
        if instance is not None and getattr(instance, "status", None) != PublicationStatus.DRAFT:
            raise PermissionDenied("Editors can only edit drafts. Ask an administrator to unpublish first.")
        if new_status and new_status != PublicationStatus.DRAFT:
            raise PermissionDenied("Editors cannot publish or archive content.")

    def perform_create(self, serializer):
        self._guard_publication(serializer)
        extra = {}
        model = serializer.Meta.model
        field_names = {f.name for f in model._meta.get_fields()}
        if "created_by" in field_names:
            extra["created_by"] = self.request.user
        if "updated_by" in field_names:
            extra["updated_by"] = self.request.user
        with transaction.atomic():
            changes = _diff(serializer)
            obj = serializer.save(**extra)
            record(self.request, AuditLog.Action.CREATE, self.get_resource_name(), obj, changes)

    def perform_update(self, serializer):
        self._guard_publication(serializer)
        extra = {}
        if "updated_by" in {f.name for f in serializer.Meta.model._meta.get_fields()}:
            extra["updated_by"] = self.request.user
        old_status = getattr(serializer.instance, "status", None)
        with transaction.atomic():
            changes = _diff(serializer)
            obj = serializer.save(**extra)
            action_name = AuditLog.Action.UPDATE
            if self.has_publication and old_status != getattr(obj, "status", None):
                action_name = {
                    PublicationStatus.PUBLISHED: AuditLog.Action.PUBLISH,
                    PublicationStatus.ARCHIVED: AuditLog.Action.ARCHIVE,
                    PublicationStatus.DRAFT: AuditLog.Action.UNPUBLISH,
                }[obj.status]
            record(self.request, action_name, self.get_resource_name(), obj, changes)

    def perform_destroy(self, instance):
        with transaction.atomic():
            record(self.request, AuditLog.Action.DELETE, self.get_resource_name(), instance)
            instance.delete()

    # ---- explicit workflow actions --------------------------------------
    def _set_status(self, request, new_status: str, audit_action: str):
        if not self.has_publication:
            raise NotFound("This resource has no publication workflow.")
        if not self.can_publish():
            raise PermissionDenied("You do not have permission to change publication status.")
        obj = self.get_object()
        with transaction.atomic():
            obj.status = new_status
            if hasattr(obj, "updated_by"):
                obj.updated_by = request.user
            obj.save()
            record(request, audit_action, self.get_resource_name(), obj, {"status": new_status})
        return Response(self.get_serializer(obj).data)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        return self._set_status(request, PublicationStatus.PUBLISHED, AuditLog.Action.PUBLISH)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def unpublish(self, request, pk=None):
        return self._set_status(request, PublicationStatus.DRAFT, AuditLog.Action.UNPUBLISH)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        return self._set_status(request, PublicationStatus.ARCHIVED, AuditLog.Action.ARCHIVE)


class PublicReadOnlyViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """
    Public, read-only access to *published* records, looked up by slug.

    CMS users may pass ``?preview=1`` to retrieve drafts (content preview).
    """

    lookup_field = "slug"
    authentication_classes = viewsets.GenericViewSet.authentication_classes

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == "retrieve" and self.is_preview():
            return qs
        return qs.filter(status=PublicationStatus.PUBLISHED)

    def is_preview(self) -> bool:
        return self.request.query_params.get("preview") in {"1", "true"} and is_cms_user(self.request.user)


def created(serializer) -> Response:
    return Response(serializer.data, status=status.HTTP_201_CREATED)
