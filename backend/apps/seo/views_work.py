"""SEO team workflow and reporting (/api/v1/admin/seo/...).

  tasks/                 lightweight SEO work items with comments and a review step
  links/                 internal linking overview (engine link graph, read-only)
  reports/               period report from saved records + imported Search Console data
  reports/export/        the same report as CSV

Permissions come from the team permission service (apps.core.access):
  seo.view     read tasks, links and reports
  seo.edit     comment; move one's own task To do -> In progress -> In review
  seo.publish  create, edit, assign, delete tasks; complete (review) or reopen them
Completing a task never changes an audit issue: issues are only resolved by the audit.
"""

from __future__ import annotations

import csv
import io
from datetime import date, timedelta

from django.db import transaction
from django.db.models import Count
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.core.access import has_perm

from . import audit, insights
from .models import SEOTask, SEOTaskComment
from .permissions import SeoRead, can_seo_publish
from .serializers import SEOTaskCommentSerializer, SEOTaskSerializer

S = SEOTask.Status
# Moves an assignee may make on their own task. Reviewers (seo.publish) may make any move.
ASSIGNEE_MOVES = {(S.TO_DO, S.IN_PROGRESS), (S.IN_PROGRESS, S.IN_REVIEW), (S.IN_REVIEW, S.IN_PROGRESS), (S.IN_PROGRESS, S.TO_DO)}
REVIEWER_ONLY_TARGETS = {S.COMPLETED}


class TaskViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin,
                  mixins.DestroyModelMixin, viewsets.GenericViewSet):
    serializer_class = SEOTaskSerializer
    permission_classes = [SeoRead]
    filterset_fields = ["status", "assigned_to", "priority", "path", "issue"]
    search_fields = ["title", "description", "path"]
    ordering_fields = ["due_date", "created_at", "updated_at", "status"]

    def get_queryset(self):
        qs = SEOTask.objects.select_related("assigned_to", "created_by", "completed_by", "issue").annotate(comment_count=Count("comments"))
        if self.request.query_params.get("mine") in {"1", "true"}:
            qs = qs.filter(assigned_to=self.request.user)
        if self.request.query_params.get("open") in {"1", "true"}:
            qs = qs.exclude(status=S.COMPLETED)
        return qs

    def _require_publish(self, message: str):
        if not can_seo_publish(self.request.user):
            raise PermissionDenied(message)

    def perform_create(self, serializer):
        self._require_publish("SEO publishing permission is required to create and assign SEO tasks.")
        with transaction.atomic():
            task = serializer.save(created_by=self.request.user)
            record(self.request, AuditLog.Action.CREATE, "seo-task", task,
                   {"title": task.title, "assigned_to": task.assigned_to.email if task.assigned_to else None, "path": task.path})

    def perform_update(self, serializer):
        self._require_publish("SEO publishing permission is required to change or reassign tasks.")
        before = {f: getattr(serializer.instance, f) for f in serializer.validated_data}
        with transaction.atomic():
            task = serializer.save()
            changes = {f: (getattr(v, "email", v) if v is not None else None) for f, v in serializer.validated_data.items() if before.get(f) != v}
            record(self.request, AuditLog.Action.UPDATE, "seo-task", task, {k: str(v)[:200] if v is not None else None for k, v in changes.items()})

    def perform_destroy(self, instance):
        self._require_publish("SEO publishing permission is required to delete tasks.")
        with transaction.atomic():
            record(self.request, AuditLog.Action.DELETE, "seo-task", instance, {"title": instance.title})
            instance.delete()

    def retrieve(self, request, *args, **kwargs):
        task = self.get_object()
        return Response({**self.get_serializer(task).data,
                         "comments": SEOTaskCommentSerializer(task.comments.select_related("author"), many=True).data,
                         "can_review": can_seo_publish(request.user)})

    @action(detail=True, methods=["post"])
    def transition(self, request, pk=None):
        task = self.get_object()
        target = request.data.get("status")
        if target not in S.values:
            raise ValidationError({"status": "Unknown status."})
        if target == task.status:
            return Response(self.get_serializer(task).data)
        user = request.user
        reviewer = can_seo_publish(user)
        if not reviewer:
            if task.assigned_to_id != user.pk or not has_perm(user, "seo.edit"):
                raise PermissionDenied("Only the assignee or an SEO reviewer can move this task.")
            if target in REVIEWER_ONLY_TARGETS or (task.status, target) not in ASSIGNEE_MOVES:
                raise PermissionDenied("Send the task for review; an SEO reviewer marks it completed.")
        elif target == S.COMPLETED and task.status != S.IN_REVIEW:
            raise ValidationError({"status": "Only tasks in review can be completed. Move it to In review first."})
        note = str(request.data.get("note", "")).strip()[:2000]
        old = task.status
        now = timezone.now()
        with transaction.atomic():
            task.status = target
            if target == S.IN_REVIEW:
                task.submitted_at = now
            if target == S.COMPLETED:
                task.completed_at, task.completed_by = now, user
            elif old == S.COMPLETED:
                task.completed_at, task.completed_by = None, None
            task.save()
            if note:
                SEOTaskComment.objects.create(task=task, author=user, body=note)
            record(request, AuditLog.Action.UPDATE, "seo-task", task, {"status": [old, target], **({"note": True} if note else {})})
        return Response(self.get_serializer(SEOTask.objects.annotate(comment_count=Count("comments")).get(pk=task.pk)).data)

    @action(detail=True, methods=["post"])
    def comments(self, request, pk=None):
        if not has_perm(request.user, "seo.edit"):
            raise PermissionDenied("SEO edit permission is required to comment.")
        task = self.get_object()
        body = str(request.data.get("body", "")).strip()
        if not body:
            raise ValidationError({"body": "Write a comment."})
        c = SEOTaskComment.objects.create(task=task, author=request.user, body=body[:5000])
        record(request, AuditLog.Action.UPDATE, "seo-task", task, {"comment": True})
        return Response(SEOTaskCommentSerializer(c).data, status=status.HTTP_201_CREATED)


class LinksView(APIView):
    permission_classes = [SeoRead]

    @extend_schema(responses=OpenApiTypes.OBJECT, summary="Internal linking overview (engine link graph)")
    def get(self, request):
        return Response(insights.link_overview())


def _period(request) -> tuple[date, date]:
    today = timezone.localdate()
    try:
        end = date.fromisoformat(request.query_params.get("end") or today.isoformat())
        start = date.fromisoformat(request.query_params.get("start") or (end - timedelta(days=29)).isoformat())
    except ValueError as exc:
        raise ValidationError({"start": "Use dates in YYYY-MM-DD format."}) from exc
    if start > end:
        raise ValidationError({"end": "The end date is before the start date."})
    if (end - start).days > 366:
        raise ValidationError({"start": "Choose a period of at most a year."})
    return start, end


def _report(request) -> dict:
    start, end = _period(request)
    result = audit.run_checks()
    return insights.report(start, end, result["findings"], result["inventory"], result["metas"])


class ReportView(APIView):
    permission_classes = [SeoRead]

    @extend_schema(responses=OpenApiTypes.OBJECT, summary="SEO period report (?start=YYYY-MM-DD&end=YYYY-MM-DD)")
    def get(self, request):
        return Response(_report(request))


class ReportExportView(APIView):
    permission_classes = [SeoRead]

    @extend_schema(responses={(200, "text/csv"): OpenApiTypes.STR}, summary="SEO period report as CSV")
    def get(self, request):
        r = _report(request)
        out = io.StringIO()
        w = csv.writer(out)
        p = r["period"]
        w.writerow(["Tavqen SEO report"])
        w.writerow(["Period", p["start"], p["end"]])
        w.writerow(["Generated", r["generated_at"].isoformat(timespec="minutes")])
        w.writerow([])
        w.writerow(["Section", "Metric", "Value", "Source"])
        h = r["health_now"]
        w.writerow(["Health (now)", "Site hygiene score", h["score"] if h["score"] is not None else "n/a", "SEO engine"])
        w.writerow(["Health (now)", "Clean indexable pages", f'{h["clean_pages"]} of {h["indexable_pages"]}', "SEO engine"])
        for sev, n in sorted(r["severity_now"].items()):
            w.writerow(["Findings (now)", sev, n, "SEO engine"])
        w.writerow(["Audit", "Saved audits in period", r["audit_runs"]["count"], "Saved records"])
        w.writerow(["Audit", "Issues first detected in period", r["issues_detected"], "Saved records"])
        w.writerow(["Audit", "Issues resolved in period", r["issues_resolved"], "Saved records"])
        w.writerow(["Audit", "Issues outstanding now", r["issues_outstanding"], "Saved records"])
        w.writerow(["Work", "Pages with SEO published in period", r["pages_published"], "Audit log"])
        w.writerow(["Work", "SEO page changes in period", r["seo_changes"], "Audit log"])
        w.writerow(["Work", "Tasks completed in period", r["tasks_completed"], "Saved records"])
        img = r["image_seo"]
        w.writerow(["Image SEO (now)", "Images with alt text or decorative", f'{img["done"]} of {img["total"]}', "SEO engine"])
        for k, v in r["internal_links"].items():
            w.writerow(["Internal links (now)", k.replace("_", " "), v, "SEO engine"])
        for g in r["search_console"]:
            w.writerow(["Search Console", f'{g["kind"]} {g["start_date"]}..{g["end_date"]} clicks', g["clicks"], "Google Search Console CSV import"])
            w.writerow(["Search Console", f'{g["kind"]} {g["start_date"]}..{g["end_date"]} impressions', g["impressions"], "Google Search Console CSV import"])
        w.writerow([])
        w.writerow(["Resolved issues", "Check", "Page", "Resolved at", "Verified by audit"])
        for i in r["issues_resolved_list"]:
            w.writerow(["", i["title"], i["path"], i["resolved_at"].isoformat(timespec="minutes") if i["resolved_at"] else "", "yes" if i["verified"] else "no"])
        response = HttpResponse(out.getvalue(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="tavqen-seo-report-{p["start"]}-{p["end"]}.csv"'
        return response
