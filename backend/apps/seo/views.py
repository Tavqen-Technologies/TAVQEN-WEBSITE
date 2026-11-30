"""SEO workspace API (/api/v1/admin/seo/...) and the public metadata resolver."""

from __future__ import annotations

import csv
import io
import re
from collections import Counter, defaultdict
from datetime import date

from django.conf import settings
from django.db import transaction
from django.db.models import Case, Count, IntegerField, Value, When
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.audit.services import record
from apps.careers.models import JobOpening
from apps.cms.models import PageContent, PageSection, SEOSettings, SiteSettings
from apps.cms.serializers import SiteSettingsSerializer
from apps.core.models import PublicationStatus
from apps.core.access import has_perm, users_with
from apps.core.permissions import is_cms_user
from apps.core.viewsets import CmsModelViewSet
from apps.media_library.models import MediaAsset
from apps.products.models import Product, ProductScreenshot
from apps.projects.models import Project, ProjectImage
from apps.services.models import Service
from apps.team.models import TeamMember

from . import audit, engine, insights, robots
from .models import RedirectRule, RobotsTxtVersion, SEOAuditRun, SEOGlobalSettings, SEOIssue, SearchPerformanceImport, SearchPerformanceRow, Severity
from .permissions import SeoExport, SeoPublisherWrite, SeoRead, SeoSuperAdminWrite, can_seo_admin, can_seo_publish
from .redirects import destination_path, invalidate_cache
from .serializers import (
    EDITABLE_FIELDS,
    TECHNICAL_FIELDS,
    PageSEOWriteSerializer,
    RedirectRuleSerializer,
    SEOGlobalSettingsSerializer,
    SEOIssueSerializer,
    media_brief,
    page_record_data,
    user_brief,
    validate_custom_json_ld,
)

SEO_RESOURCES = ["seo-page", "seo-redirect", "seo-robots", "seo-settings", "seo-issue", "seo-audit", "seo-import", "seo-task", "seo", "media"]


def _needs_confirmation(message: str, items: list[str]) -> Response:
    return Response(
        {"error": {"message": message, "code": "confirmation_required", "fields": {"confirm": items}}},
        status=status.HTTP_409_CONFLICT,
    )


# ---------------------------------------------------------------------------
# Public resolver (used by the React app; mirrors the server-rendered HTML)
# ---------------------------------------------------------------------------


def resolve_public(path: str, preview: bool = False) -> dict:
    """Live metadata for a path. Only published SEO snapshots are used."""
    ctx = engine.Context()
    path = engine.normalize_path(path)
    entry = engine.entry_for_path(path)
    if entry is not None and not entry.public and not preview:
        entry_for_meta = None
    else:
        entry_for_meta = entry
    live = engine.live_values(path) if entry_for_meta is not None else {}
    meta = engine.effective_meta(entry_for_meta, live, ctx, path=path)
    if entry_for_meta is not None and not entry_for_meta.public:
        # Draft preview: show the content's metadata but never let it be indexed.
        meta["directives"]["noindex"] = True
        meta["robots"] = engine.robots_content(meta["directives"])
    sd = engine.structured_data(entry_for_meta, meta, live, ctx) if entry_for_meta is not None and entry_for_meta.public else {"blocks": []}
    known = entry is not None or path.startswith(engine.PRIVATE_PREFIXES)
    return {
        **{k: meta[k] for k in ("title", "description", "canonical", "robots", "og", "twitter", "site_name")},
        "noindex": meta["directives"]["noindex"],
        "json_ld": [{k: v for k, v in b.items() if k != "_source"} for b in sd["blocks"]],
        "status": 200 if known and (entry is None or entry.public or preview) else 404,
        "verification": {"google": ctx.site.google_site_verification, "bing": ctx.g.bing_site_verification},
        "google_analytics_id": ctx.g.google_analytics_id,
    }


@api_view(["GET"])
@permission_classes([AllowAny])
def public_resolve(request):
    path = request.query_params.get("path", "/")[:300]
    preview = request.query_params.get("preview") in {"1", "true"} and is_cms_user(request.user)
    data = resolve_public(path, preview=preview)
    data.pop("verification", None)
    data.pop("google_analytics_id", None)
    return Response(data)


# ---------------------------------------------------------------------------
# Overview
# ---------------------------------------------------------------------------


class OverviewView(APIView):
    permission_classes = [SeoRead]

    def get(self, request):
        result = audit.run_checks()
        findings, inventory, metas = result["findings"], result["inventory"], result["metas"]
        public = [e for e in inventory if e.public]
        records = {r.path: r for r in SEOSettings.objects.all()}
        indexable = [p for p, m in metas.items() if not m["directives"]["noindex"]]
        by_code = Counter(f["code"] for f in findings)
        pages_with = lambda codes: len({f["path"] for f in findings if f["code"] in codes})  # noqa: E731
        with_seo = sum(1 for e in public if (records.get(e.path) and records[e.path].live) or (e.default_title_source or "").endswith("SEO title field"))
        severity_counts = Counter(f["severity"] for f in findings)
        latest = SEOAuditRun.objects.first()
        open_issues = SEOIssue.objects.filter(status__in=[SEOIssue.Status.OPEN, SEOIssue.Status.IN_PROGRESS])
        pending = SEOSettings.objects.filter(workflow_status__in=[SEOSettings.Workflow.NEEDS_REVIEW, SEOSettings.Workflow.APPROVED])
        return Response({
            "cards": {
                "published_pages": len(public),
                "with_seo_metadata": with_seo,
                "missing_seo_title": pages_with({"missing_seo_title"}),
                # No description at all, or only the site-wide default leaking onto the page.
                "missing_description": len({f["path"] for f in findings if f["code"] == "missing_description" or f["key"].endswith(":default")}),
                "custom_canonical": sum(1 for e in public if records.get(e.path) and (records[e.path].live or {}).get("canonical_url")),
                "noindex": sum(1 for p, m in metas.items() if m["directives"]["noindex"]),
                "missing_alt": pages_with({"missing_alt"}),
                "duplicate_titles": pages_with({"duplicate_title"}),
                "duplicate_descriptions": pages_with({"duplicate_description"}),
                "needs_attention": len({f["path"] for f in findings if f["severity"] in {Severity.CRITICAL, Severity.WARNING}}),
            },
            "severity": {s: severity_counts.get(s, 0) for s in Severity.values},
            "top_issues": [
                {"code": code, "count": count, **{k: audit.CHECKS[code][k] for k in ("title", "severity", "category")}}
                for code, count in sorted(by_code.items(), key=lambda kv: (audit.SEVERITY_ORDER[audit.CHECKS[kv[0]]["severity"]], -kv[1]))
            ],
            "health": audit.health_score(findings, len(indexable)),
            "canonical_note": "Every page automatically gets a self-referencing canonical URL, so no page is ever missing one.",
            "last_audit": {
                "id": latest.pk, "finished_at": latest.finished_at, "counts": latest.counts,
                "triggered_by": latest.triggered_by.email if latest.triggered_by else "",
            } if latest else None,
            "open_issues": open_issues.count(),
            "assigned_to_me": open_issues.filter(assigned_to=request.user).count(),
            "pending_review": [
                {"path": r.path, "workflow_status": r.workflow_status, "updated_by": user_brief(r.updated_by), "updated_at": r.updated_at}
                for r in pending.select_related("updated_by")[:10]
            ],
            "redirects": RedirectRule.objects.filter(is_active=True).count(),
            # Phase 3 additions (read-only, derived from the same audit + saved records).
            "resolved_issues": SEOIssue.objects.filter(status=SEOIssue.Status.RESOLVED).count(),
            "needs_attention": insights.needs_attention(findings),
            "progress": insights.progress(findings, inventory, metas),
            "my_work": insights.my_work(request.user),
            "image_seo": insights.image_completion(),
            "technical_notes": insights.technical_notes([e.path for e in public]),
            "data_sources": insights.data_sources(),
            "limitations": [
                "Checks read CMS data directly; pages are not fetched over the network.",
                "External links, page speed and Google’s actual index status are not checked.",
                "Ranking positions appear only from imported Search Console data.",
            ],
        })


# ---------------------------------------------------------------------------
# Page optimization
# ---------------------------------------------------------------------------


def _entry_or_404(path: str) -> engine.Entry:
    path = engine.normalize_path(path)
    entry = engine.entry_for_path(path)
    if entry is None:
        rec = SEOSettings.objects.filter(path=path).first()
        if rec is None:
            raise ValidationError({"path": "No page exists at this address."})
        entry = engine.Entry(path=path, kind="custom", label=path, status="unknown", updated_at=rec.updated_at)
    return entry


def _working_values(rec: SEOSettings | None) -> dict:
    return rec.snapshot() if rec else {}


class PageSEOViewSet(viewsets.ViewSet):
    permission_classes = [SeoRead]

    def list(self, request):
        ctx = engine.Context()
        inventory = engine.build_inventory()
        records = {r.path: r for r in SEOSettings.objects.select_related("assigned_to", "updated_by")}
        issues = defaultdict(Counter)
        for i in SEOIssue.objects.filter(status__in=[SEOIssue.Status.OPEN, SEOIssue.Status.IN_PROGRESS]).values("path", "severity"):
            issues[i["path"]][i["severity"]] += 1
        included, excluded = engine.sitemap_entries(inventory, ctx)
        excluded_reason = {x["path"]: x["reason"] for x in excluded}
        rows = []
        for e in inventory:
            rec = records.get(e.path)
            meta = engine.effective_meta(e, (rec.live if rec else {}) or {}, ctx)
            rows.append({
                "path": e.path, "kind": e.kind, "kind_label": e.kind_label, "label": e.label, "status": e.status,
                "admin_url": e.admin_url, "updated_at": e.updated_at,
                "title": meta["title"], "description": meta["description"], "robots": meta["robots"],
                "in_sitemap": e.path not in excluded_reason, "sitemap_reason": excluded_reason.get(e.path, ""),
                "has_record": rec is not None,
                "workflow_status": rec.workflow_status if rec else "",
                "has_unpublished_changes": bool(rec and rec.workflow_status != SEOSettings.Workflow.PUBLISHED and rec.working_differs_from_live()),
                "assigned_to": user_brief(rec.assigned_to) if rec else None,
                "focus_keyword": rec.focus_keyword if rec else "",
                "issues": dict(issues.get(e.path, {})),
                "completeness": insights.page_completeness(e, (rec.live if rec else {}) or {}, meta) if e.public else None,
            })
        return Response({"results": rows})

    # Method name must not be "detail": DRF uses ViewSet.detail as a flag.
    @action(detail=False, methods=["get"], url_path="detail")
    def page_detail(self, request):
        path = request.query_params.get("path", "")
        entry = _entry_or_404(path)
        ctx = engine.Context()
        rec = SEOSettings.objects.select_related(
            "og_image", "twitter_image", "assigned_to", "created_by", "updated_by", "approved_by", "published_by"
        ).filter(path=entry.path).first()
        live = dict(rec.live) if rec and rec.live else {}
        working = _working_values(rec)
        live_meta = engine.effective_meta(entry, live, ctx)
        working_meta = engine.effective_meta(entry, working, ctx)
        sd = engine.structured_data(entry, working_meta, {**working, "_preview": True}, ctx)
        inventory = engine.build_inventory(include_custom=False)
        graph = engine.link_graph(inventory, ctx)
        issues = SEOIssue.objects.filter(path=entry.path).exclude(status=SEOIssue.Status.RESOLVED)
        history = AuditLog.objects.filter(resource="seo-page", object_id=str(rec.pk)).order_by("-created_at")[:50] if rec else []
        dup_titles = [
            e.path for e in inventory
            if e.path != entry.path and e.public
            and engine.effective_meta(e, engine.live_values(e.path), ctx)["title"].strip().lower() == working_meta["title"].strip().lower()
        ]
        return Response({
            "entry": {
                "path": entry.path, "kind": entry.kind, "kind_label": entry.kind_label, "label": entry.label,
                "status": entry.status, "public": entry.public, "admin_url": entry.admin_url, "slug": entry.slug,
                "h1": entry.h1, "updated_at": entry.updated_at, "url": f"{ctx.base}{entry.path}",
            },
            "defaults": {
                "title": entry.default_title, "title_source": entry.default_title_source,
                "description": entry.default_description, "description_source": entry.default_description_source,
                "image": media_brief(entry.default_image),
                "site_name": ctx.site.site_name, "title_template": ctx.g.title_template,
                "site_description": ctx.site.default_seo_description or ctx.site.description,
                "site_image": media_brief(ctx.site.default_og_image),
                "fallback_image": engine.absolute(ctx.base, engine.FALLBACK_OG_IMAGE),
                "base_url": ctx.base,
                "robots_defaults": {
                    "max_snippet": ctx.g.default_max_snippet, "max_image_preview": ctx.g.default_max_image_preview,
                    "max_video_preview": ctx.g.default_max_video_preview, "discourage_indexing": ctx.g.discourage_indexing,
                },
            },
            "record": page_record_data(rec),
            "live": live_meta,
            "working": working_meta,
            "structured_data": sd,
            "duplicate_title_paths": dup_titles,
            "links": {
                "inbound": graph["inbound"].get(entry.path, []),
                "outbound": graph["outbound"].get(entry.path, []),
                "broken": [b for b in graph["broken"] if b["from"] == entry.path],
                "suggestions": engine.related_suggestions(entry, inventory),
            },
            "issues": SEOIssueSerializer(issues, many=True).data,
            "history": [
                {"id": h.id, "actor_email": h.actor_email, "action": h.action, "action_label": h.get_action_display(), "changes": h.changes, "created_at": h.created_at}
                for h in history
            ],
            "permissions": {"publish": can_seo_publish(request.user), "technical": can_seo_publish(request.user)},
        })

    @action(detail=False, methods=["post"])
    def preview(self, request):
        """Effective metadata and JSON-LD for unsaved values (live editor preview)."""
        entry = _entry_or_404(request.data.get("path", ""))
        ctx = engine.Context()
        values = {k: request.data.get(k) for k in EDITABLE_FIELDS if k in request.data}
        values["og_image_id"] = values.pop("og_image", None)
        values["twitter_image_id"] = values.pop("twitter_image", None)
        errors = {}
        try:
            values["custom_json_ld"] = validate_custom_json_ld(values.get("custom_json_ld"))
        except ValidationError as exc:
            errors["custom_json_ld"] = exc.detail
            values["custom_json_ld"] = None
        meta = engine.effective_meta(entry, values, ctx)
        sd = engine.structured_data(entry, meta, {**values, "_preview": True}, ctx)
        return Response({"meta": meta, "structured_data": sd, "errors": errors})

    @action(detail=False, methods=["post"])
    def save(self, request):
        entry = _entry_or_404(request.data.get("path", ""))
        user = request.user
        publisher = can_seo_publish(user)
        rec = SEOSettings.objects.filter(path=entry.path).first()
        serializer = PageSEOWriteSerializer(rec, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if not publisher:
            changed = [f for f in TECHNICAL_FIELDS if f in data and data[f] != (getattr(rec, f) if rec else SEOSettings._meta.get_field(f).get_default())]
            if changed:
                raise PermissionDenied(
                    "Indexing, canonical and structured data settings need SEO publishing permission: " + ", ".join(changed) + "."
                )
        intent = request.data.get("intent", "save")  # save | submit | publish
        if intent == "publish" and not publisher:
            raise PermissionDenied("You need SEO publishing permission to publish. Submit the changes for review instead.")
        with transaction.atomic():
            creating = rec is None
            changes = {k: (str(v)[:200] if not isinstance(v, (bool, int, type(None))) else v) for k, v in data.items()
                       if creating or getattr(rec, k, None) != v}
            rec = serializer.save(
                path=entry.path, updated_by=user,
                **({"created_by": user} if creating else {}),
            )
            if changes:
                rec.workflow_status = SEOSettings.Workflow.DRAFT
            if intent == "submit":
                rec.workflow_status = SEOSettings.Workflow.NEEDS_REVIEW
                rec.submitted_at = timezone.now()
            rec.save()
            record(request, AuditLog.Action.CREATE if creating else AuditLog.Action.UPDATE, "seo-page", rec,
                   {**changes, **({"workflow": rec.workflow_status} if intent == "submit" else {})})
        if intent == "publish":
            return self._publish(request, rec, entry)
        return Response({"record": page_record_data(rec)})

    def _high_impact(self, rec: SEOSettings, entry: engine.Entry) -> list[str]:
        if not entry.public:
            return []
        live = rec.live or {}
        items = []
        if rec.noindex and not live.get("noindex"):
            items.append(f"{entry.label} ({entry.path}) will be removed from search results (noindex).")
        if rec.nofollow and not live.get("nofollow"):
            items.append("Search engines will stop following links on this page (nofollow).")
        base = SEOGlobalSettings.load().base_url
        canonical = (rec.canonical_url or "").strip()
        if canonical and canonical != (live.get("canonical_url") or "") and canonical.rstrip("/") != f"{base}{entry.path}".rstrip("/"):
            items.append(f"Search engines will be asked to index {canonical} instead of this page.")
        if rec.max_snippet == 0 and live.get("max_snippet") != 0:
            items.append("Search results will show no text snippet for this page.")
        return items

    def _publish(self, request, rec: SEOSettings, entry: engine.Entry):
        if not can_seo_publish(request.user):
            raise PermissionDenied("You need SEO publishing permission to publish SEO changes.")
        risky = self._high_impact(rec, entry)
        if risky and not request.data.get("confirm"):
            return _needs_confirmation("This change affects how the page appears in search. Confirm to publish.", risky)
        now = timezone.now()
        with transaction.atomic():
            rec.live = rec.snapshot()
            rec.workflow_status = SEOSettings.Workflow.PUBLISHED
            rec.published_by, rec.published_at = request.user, now
            if not rec.approved_by_id or rec.approved_at is None or (rec.submitted_at and rec.approved_at < rec.submitted_at):
                rec.approved_by, rec.approved_at = request.user, now
            rec.save()
            record(request, AuditLog.Action.PUBLISH, "seo-page", rec, {"workflow": "published", **({"confirmed": risky} if risky else {})})
        return Response({"record": page_record_data(rec)})

    @action(detail=False, methods=["post"])
    def transition(self, request):
        entry = _entry_or_404(request.data.get("path", ""))
        rec = get_object_or_404(SEOSettings, path=entry.path)
        act = request.data.get("action")
        user = request.user
        now = timezone.now()
        W = SEOSettings.Workflow
        if act == "submit":
            rec.workflow_status, rec.submitted_at = W.NEEDS_REVIEW, now
        elif act in {"approve", "request_changes", "publish", "unpublish"}:
            if not can_seo_publish(user):
                raise PermissionDenied("You need SEO publishing permission to review SEO changes.")
            if act == "publish":
                return self._publish(request, rec, entry)
            if act == "approve":
                rec.workflow_status, rec.approved_by, rec.approved_at = W.APPROVED, user, now
            elif act == "request_changes":
                rec.workflow_status = W.DRAFT
            else:  # unpublish: the page goes back to its content defaults
                rec.live, rec.workflow_status = {}, W.DRAFT
        elif act == "discard":
            # Restore the working copy to what is live (or empty if never published).
            live = rec.live or {}
            for f in SEOSettings.SNAPSHOT_FIELDS:
                field_name = f[:-3] if f.endswith("_id") else f
                default = SEOSettings._meta.get_field(field_name).get_default()
                setattr(rec, f, live.get(f, default))
            rec.workflow_status = W.PUBLISHED if live else W.DRAFT
        else:
            raise ValidationError({"action": "Unknown action."})
        rec.updated_by = user
        rec.save()
        note = (request.data.get("note") or "")[:300]
        record(request, AuditLog.Action.UNPUBLISH if act == "unpublish" else AuditLog.Action.UPDATE, "seo-page", rec,
               {"workflow": act, **({"note": note} if note else {})})
        return Response({"record": page_record_data(rec)})

    @action(detail=False, methods=["post"])
    def assign(self, request):
        if not can_seo_publish(request.user):
            raise PermissionDenied("SEO publishing permission is required to assign SEO work.")
        paths = [engine.normalize_path(p) for p in request.data.get("paths", [])][:200]
        user_id = request.data.get("user_id")
        assignee = None
        if user_id:
            assignee = User.objects.filter(pk=user_id, is_active=True).first()
            if assignee is None or not has_perm(assignee, "seo.edit"):
                raise ValidationError({"user_id": "Assign SEO work to a staff member who can edit SEO."})
        known = {e.path for e in engine.build_inventory()}
        bad = [p for p in paths if p not in known]
        if bad:
            raise ValidationError({"paths": f"Unknown page(s): {', '.join(bad[:5])}."})
        with transaction.atomic():
            for p in paths:
                rec, created = SEOSettings.objects.get_or_create(path=p, defaults={"created_by": request.user})
                rec.assigned_to = assignee
                rec.updated_by = request.user
                rec.save(update_fields=["assigned_to", "updated_by", "updated_at"])
                record(request, AuditLog.Action.UPDATE, "seo-page", rec, {"assigned_to": assignee.email if assignee else None})
        return Response({"updated": len(paths)})


class TeamView(APIView):
    """Staff that SEO work can be assigned to (anyone who can edit SEO)."""

    permission_classes = [SeoRead]

    def get(self, request):
        users = users_with("seo.edit")
        return Response([{**user_brief(u), "role": u.role} for u in users])


class HistoryView(APIView):
    permission_classes = [SeoRead]

    def get(self, request):
        qs = AuditLog.objects.filter(resource__in=SEO_RESOURCES)
        if request.query_params.get("resource") in SEO_RESOURCES:
            qs = qs.filter(resource=request.query_params["resource"])
        if request.query_params.get("object_id"):
            qs = qs.filter(object_id=request.query_params["object_id"])
        if request.query_params.get("resource") is None:
            qs = qs.exclude(resource="media", action=AuditLog.Action.CREATE)
        return Response([
            {"id": h.id, "actor_email": h.actor_email, "action": h.action, "action_label": h.get_action_display(),
             "resource": h.resource, "object_id": h.object_id, "object_repr": h.object_repr, "changes": h.changes, "created_at": h.created_at}
            for h in qs.order_by("-created_at")[:200]
        ])


# ---------------------------------------------------------------------------
# Audit and issues
# ---------------------------------------------------------------------------


class AuditRunView(APIView):
    permission_classes = [SeoPublisherWrite]

    def get(self, request):
        return Response([
            {"id": r.pk, "started_at": r.started_at, "finished_at": r.finished_at, "pages_scanned": r.pages_scanned,
             "counts": r.counts, "triggered_by": r.triggered_by.email if r.triggered_by else ""}
            for r in SEOAuditRun.objects.select_related("triggered_by")[:30]
        ])

    def post(self, request):
        result = audit.run_checks()
        run = audit.persist(result["findings"], request.user, pages_scanned=sum(1 for e in result["inventory"] if e.public))
        record(request, AuditLog.Action.CREATE, "seo-audit", run, {"findings": len(result["findings"]), **run.counts})
        return Response({"id": run.pk, "counts": run.counts, "findings": len(result["findings"]), "finished_at": run.finished_at})


class IssueViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    # Severity is ordered by impact (critical first), not alphabetically.
    queryset = SEOIssue.objects.select_related("assigned_to").annotate(
        severity_rank=Case(*[When(severity=s, then=Value(r)) for s, r in audit.SEVERITY_ORDER.items()], default=Value(9), output_field=IntegerField())
    )
    serializer_class = SEOIssueSerializer
    permission_classes = [SeoRead]
    filterset_fields = ["severity", "status", "code", "page_kind", "page_status", "assigned_to", "path"]
    search_fields = ["path", "page_label", "message"]
    ordering_fields = ["severity_rank", "status", "path", "last_seen", "code"]
    ordering = ["severity_rank", "path"]

    def perform_update(self, serializer):
        data = serializer.validated_data
        user = self.request.user
        if not can_seo_publish(user):
            if "assigned_to" in data and data["assigned_to"] != serializer.instance.assigned_to:
                raise PermissionDenied("You need SEO publishing permission to assign issues.")
            if data.get("status") == SEOIssue.Status.IGNORED:
                raise PermissionDenied("You need SEO publishing permission to ignore issues.")
        extra = {"updated_by": user}
        if data.get("status") == SEOIssue.Status.RESOLVED and serializer.instance.status != SEOIssue.Status.RESOLVED:
            # A click is not proof: re-run the audit checks and only accept the change
            # when the finding is really gone.
            current = {f["key"] for f in audit.run_checks()["findings"]}
            if serializer.instance.key in current:
                raise ValidationError({"status": "The audit still detects this issue. Fix it on the page (and publish the SEO changes), then mark it resolved."})
            extra["resolved_at"] = timezone.now()
            extra["details"] = {**(serializer.instance.details or {}), "verified": True, "verified_at": timezone.now().isoformat()}
        elif data.get("status") in {SEOIssue.Status.OPEN, SEOIssue.Status.IN_PROGRESS}:
            extra["resolved_at"] = None
        if data.get("status") and data["status"] != SEOIssue.Status.IGNORED:
            extra["ignore_reason"] = ""
        obj = serializer.save(**extra)
        record(self.request, AuditLog.Action.UPDATE, "seo-issue", obj,
               {k: (v.email if hasattr(v, "email") else v) for k, v in data.items()})

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """Tracked issue counts by status and by severity (open issues only)."""
        by_status = dict(SEOIssue.objects.values_list("status").annotate(n=Count("pk")))
        open_by_sev = dict(SEOIssue.objects.filter(status__in=[SEOIssue.Status.OPEN, SEOIssue.Status.IN_PROGRESS]).values_list("severity").annotate(n=Count("pk")))
        return Response({"by_status": {k: by_status.get(k, 0) for k in SEOIssue.Status.values},
                         "open_by_severity": {k: open_by_sev.get(k, 0) for k in Severity.values}})

    @action(detail=False, methods=["get"])
    def checks(self, request):
        return Response({code: {**meta, "severity": str(meta["severity"])} for code, meta in audit.CHECKS.items()})


# ---------------------------------------------------------------------------
# Redirects
# ---------------------------------------------------------------------------


class RedirectViewSet(CmsModelViewSet):
    permission_resource = "seo"
    queryset = RedirectRule.objects.select_related("created_by", "updated_by")
    serializer_class = RedirectRuleSerializer
    permission_classes = [SeoPublisherWrite]
    filterset_fields = ["redirect_type", "is_active"]
    search_fields = ["source_path", "destination", "note"]
    ordering_fields = ["source_path", "created_at", "updated_at", "hit_count"]
    resource_name = "seo-redirect"
    has_publication = False

    def _respond_with_warnings(self, response):
        warnings = getattr(self, "_warnings", [])
        if isinstance(response.data, dict):
            response.data["warnings"] = warnings
        return response

    def perform_create(self, serializer):
        super().perform_create(serializer)
        self._warnings = serializer.context.get("warnings", [])
        invalidate_cache()

    def perform_update(self, serializer):
        super().perform_update(serializer)
        self._warnings = serializer.context.get("warnings", [])
        invalidate_cache()

    def create(self, request, *args, **kwargs):
        return self._respond_with_warnings(super().create(request, *args, **kwargs))

    def update(self, request, *args, **kwargs):
        return self._respond_with_warnings(super().update(request, *args, **kwargs))

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if obj.hit_count > 0 and request.query_params.get("confirm") not in {"1", "true"}:
            return _needs_confirmation(
                "This redirect is in use. Deleting it may send visitors and search engines to a missing page.",
                [f"Used {obj.hit_count} time(s), last on {obj.last_hit_at:%Y-%m-%d}." if obj.last_hit_at else f"Used {obj.hit_count} time(s)."],
            )
        response = super().destroy(request, *args, **kwargs)
        invalidate_cache()
        return response

    @action(detail=False, methods=["post"])
    def check(self, request):
        """Dry-run validation used by the editor while typing."""
        inst = RedirectRule.objects.filter(pk=request.data.get("id")).first() if request.data.get("id") else None
        serializer = RedirectRuleSerializer(inst, data={**request.data, "confirm": True}, partial=inst is not None)
        if serializer.is_valid():
            return Response({"valid": True, "errors": {}, "warnings": serializer.context.get("warnings", [])})
        return Response({"valid": False, "errors": serializer.errors, "warnings": []})

    @action(detail=False, methods=["post"])
    def flatten(self, request):
        """Point every chained redirect straight at its final destination."""
        rules = {r.source_path: r for r in RedirectRule.objects.filter(is_active=True)}
        changed = []
        with transaction.atomic():
            for src, rule in rules.items():
                if rule.redirect_type == RedirectRule.Type.GONE:
                    continue
                seen, current, final, final_rule = {src}, destination_path(rule.destination), rule.destination, None
                while current is not None and current in rules and current not in seen:
                    seen.add(current)
                    final_rule = rules[current]
                    if final_rule.redirect_type == RedirectRule.Type.GONE:
                        break
                    final = final_rule.destination
                    current = destination_path(final)
                if final_rule is None or current in seen:
                    continue  # no chain, or a loop (left for a person to resolve)
                if final_rule.redirect_type == RedirectRule.Type.GONE:
                    continue
                if final != rule.destination:
                    record(request, AuditLog.Action.UPDATE, "seo-redirect", rule, {"destination": final, "flattened_from": rule.destination})
                    rule.destination = final
                    rule.updated_by = request.user
                    rule.save(update_fields=["destination", "updated_by", "updated_at"])
                    changed.append({"source": src, "destination": final})
        invalidate_cache()
        return Response({"updated": changed})


# ---------------------------------------------------------------------------
# Sitemap, robots, structured data
# ---------------------------------------------------------------------------


class SitemapView(APIView):
    permission_classes = [SeoRead]

    def get(self, request):
        ctx = engine.Context()
        included, excluded = engine.sitemap_entries(ctx=ctx)
        g = ctx.g
        return Response({
            "url": f"{ctx.base}/sitemap.xml",
            "generated_at": timezone.now(),
            "generation": "Generated on every request from published content, so it is always current. No regeneration is needed.",
            "included": included,
            "excluded": excluded,
            "settings": {
                "sitemap_include_products": g.sitemap_include_products, "sitemap_include_projects": g.sitemap_include_projects,
                "sitemap_include_jobs": g.sitemap_include_jobs, "sitemap_include_legal": g.sitemap_include_legal,
            },
            "notes": [
                "lastmod is the content record’s real last-updated time.",
                "priority and changefreq are omitted: Google ignores them.",
                "A single sitemap file is used; a sitemap index is only needed above 50,000 URLs.",
            ],
        })


class RobotsView(APIView):
    permission_classes = [SeoSuperAdminWrite]

    def get(self, request):
        base = SEOGlobalSettings.load().base_url
        active = robots.active_version()
        return Response({
            "url": f"{base}/robots.txt",
            "served": robots.served_robots(base),
            "content": active.content if active else robots.default_robots(base),
            "is_default": active is None,
            "default": robots.default_robots(base),
            "versions": [
                {"id": v.pk, "note": v.note, "is_active": v.is_active, "created_at": v.created_at,
                 "created_by": v.created_by.email if v.created_by else "", "content": v.content}
                for v in RobotsTxtVersion.objects.select_related("created_by")[:30]
            ],
            "can_edit": can_seo_admin(request.user),
        })

    def post(self, request):
        content = str(request.data.get("content", ""))[: robots.MAX_BYTES + 1]
        result = robots.validate_robots(content, _public_paths())
        if result["errors"]:
            raise ValidationError({"content": result["errors"]})
        if result["full_block"] and not request.data.get("confirm_full_block"):
            return _needs_confirmation("These rules would block search engines from the entire site.", result["warnings"][:1])
        with transaction.atomic():
            RobotsTxtVersion.objects.filter(is_active=True).update(is_active=False)
            v = RobotsTxtVersion.objects.create(content=content, note=str(request.data.get("note", ""))[:240], is_active=True, created_by=request.user)
            record(request, AuditLog.Action.PUBLISH, "seo-robots", v, {"note": v.note, "warnings": result["warnings"][:5]})
        return Response({"id": v.pk, "warnings": result["warnings"]}, status=status.HTTP_201_CREATED)


def _public_paths() -> list[str]:
    return [e.path for e in engine.build_inventory(include_custom=False) if e.public]


@api_view(["POST"])
@permission_classes([SeoRead])
def robots_validate(request):
    base = SEOGlobalSettings.load().base_url
    content = str(request.data.get("content", ""))[: robots.MAX_BYTES + 1]
    result = robots.validate_robots(content, _public_paths())
    preview = content if content.strip() else robots.default_robots(base)
    if f"sitemap: {base}/sitemap.xml" not in preview.lower():
        preview = preview.rstrip("\n") + f"\n\nSitemap: {base}/sitemap.xml\n"
    return Response({**result, "preview": preview})


@api_view(["POST"])
@permission_classes([SeoSuperAdminWrite])
def robots_restore(request):
    version_id = request.data.get("version_id")
    with transaction.atomic():
        if version_id in (None, "", "default"):
            RobotsTxtVersion.objects.filter(is_active=True).update(is_active=False)
            record(request, AuditLog.Action.UPDATE, "seo-robots", None, {"restored": "default"})
            return Response({"restored": "default"})
        old = get_object_or_404(RobotsTxtVersion, pk=version_id)
        result = robots.validate_robots(old.content, _public_paths())
        if result["full_block"] and not request.data.get("confirm_full_block"):
            return _needs_confirmation("That version blocks search engines from the entire site.", result["warnings"][:1])
        RobotsTxtVersion.objects.filter(is_active=True).update(is_active=False)
        v = RobotsTxtVersion.objects.create(content=old.content, note=f"Restored version #{old.pk}", is_active=True, created_by=request.user)
        record(request, AuditLog.Action.PUBLISH, "seo-robots", v, {"restored_from": old.pk})
    return Response({"id": v.pk})


class StructuredDataView(APIView):
    permission_classes = [SeoRead]

    def get(self, request):
        ctx = engine.Context()
        records = {r.path: r for r in SEOSettings.objects.all()}
        pages = []
        for e in engine.build_inventory(include_custom=False):
            if not e.public:
                continue
            live = dict(records[e.path].live) if e.path in records and records[e.path].live else {}
            meta = engine.effective_meta(e, live, ctx)
            sd = engine.structured_data(e, meta, live, ctx)
            pages.append({
                "path": e.path, "label": e.label, "kind": e.kind, "kind_label": e.kind_label,
                "types": [b.get("@type") for b in sd["blocks"]],
                "blocks": sd["blocks"], "warnings": sd["warnings"], "conflicts": sd["conflicts"],
                "has_custom": bool(live.get("custom_json_ld")),
                "noindex": meta["directives"]["noindex"],
            })
        return Response({
            "organization": engine.organization_schema(ctx),
            "pages": pages,
            "rules": [
                "Generated from CMS records only. Ratings, reviews, prices, availability and addresses are never invented.",
                "A custom block replaces generated blocks of the same @type, so a page never carries duplicates.",
                "JSON-LD is escaped before it is placed in the page, so it cannot inject markup or scripts.",
            ],
        })


# ---------------------------------------------------------------------------
# Image SEO
# ---------------------------------------------------------------------------

GENERIC_ALT = {"image", "photo", "picture", "img", "logo", "screenshot", "banner", "cover", "icon", "untitled", "placeholder", "graphic"}
UNCLEAR_FILENAME = re.compile(r"^(img|dsc|dscn|pxl|image|photo|screenshot|screen shot|whatsapp image|untitled)[\s_-]*\d*|^[0-9a-f]{16,}$|^\d+$", re.I)
LARGE_BYTES = 400 * 1024


def _media_usage() -> dict[int, list[dict]]:
    usage: dict[int, list[dict]] = defaultdict(list)

    def add(mid, label, path, admin_url, field, public):
        if mid:
            usage[mid].append({"label": label, "path": path, "admin_url": admin_url, "field": field, "public": public})

    for p in Product.objects.all():
        pub = p.status == PublicationStatus.PUBLISHED
        add(p.logo_id, p.name, f"/products/{p.slug}", f"/admin/products/{p.pk}", "Logo", pub)
        add(p.cover_id, p.name, f"/products/{p.slug}", f"/admin/products/{p.pk}", "Cover", pub)
    for s in ProductScreenshot.objects.select_related("product"):
        add(s.media_id, s.product.name, f"/products/{s.product.slug}", f"/admin/products/{s.product_id}", "Screenshot", s.product.status == PublicationStatus.PUBLISHED)
    for p in Project.objects.all():
        add(p.cover_id, p.title, f"/projects/{p.slug}", f"/admin/projects/{p.pk}", "Cover", p.status == PublicationStatus.PUBLISHED)
    for g in ProjectImage.objects.select_related("project"):
        add(g.media_id, g.project.title, f"/projects/{g.project.slug}", f"/admin/projects/{g.project_id}", "Gallery", g.project.status == PublicationStatus.PUBLISHED)
    for pg in PageContent.objects.all():
        add(pg.og_image_id, pg.title, engine.PAGE_KEY_ROUTES.get(pg.key, ""), f"/admin/pages/{pg.pk}", "Social image", pg.status == PublicationStatus.PUBLISHED)
    for s in PageSection.objects.select_related("page"):
        add(s.image_id, f"{s.page.title} · {s.key}", engine.PAGE_KEY_ROUTES.get(s.page.key, ""), f"/admin/pages/{s.page_id}", "Section image",
            s.page.status == PublicationStatus.PUBLISHED and s.is_visible)
    for t in TeamMember.objects.all():
        add(t.photo_id, t.name, "/about", f"/admin/team/{t.pk}", "Team photo", t.status == PublicationStatus.PUBLISHED)
    for svc in Service.objects.all():
        add(svc.image_id, svc.title, "/what-we-build", f"/admin/services/{svc.pk}", "Service image", svc.status == PublicationStatus.PUBLISHED)
    site = SiteSettings.load()
    add(site.default_og_image_id, "Site default", "*", "/admin/seo/settings", "Default social image", True)
    g = SEOGlobalSettings.load()
    add(g.organization_logo_id, "Organization", "/", "/admin/seo/settings", "Organization logo", True)
    for r in SEOSettings.objects.all():
        add(r.og_image_id, r.path, r.path, f"/admin/seo/pages/edit?path={r.path}", "SEO social image", bool(r.live))
        add(r.twitter_image_id, r.path, r.path, f"/admin/seo/pages/edit?path={r.path}", "SEO X image", bool(r.live))
    return usage


class ImageSEOView(APIView):
    permission_classes = [SeoRead]

    def get(self, request):
        usage = _media_usage()
        assets = list(MediaAsset.objects.all())
        alt_counts = Counter((m.alt_text or "").strip().lower() for m in assets if (m.alt_text or "").strip())
        rows = []
        for m in assets:
            alt = (m.alt_text or "").strip()
            stem = (m.original_filename or "").rsplit(".", 1)[0]
            flags = []
            if not alt and not m.is_decorative:
                flags.append("missing_alt")
            if alt and (alt.lower() in GENERIC_ALT or alt.lower() == stem.lower()):
                flags.append("generic_alt")
            if alt and alt_counts[alt.lower()] >= 3:
                flags.append("repeated_alt")
            if m.size_bytes > LARGE_BYTES:
                flags.append("large_file")
            if stem and UNCLEAR_FILENAME.match(stem.strip()):
                flags.append("unclear_filename")
            uses = usage.get(m.pk, [])
            if not uses:
                flags.append("unused")
            rows.append({
                "id": m.pk, "url": m.file.url if m.file else "", "title": m.title, "original_filename": m.original_filename,
                "alt_text": m.alt_text, "is_decorative": m.is_decorative, "width": m.width, "height": m.height,
                "size_bytes": m.size_bytes, "format": (m.mime_type or "").replace("image/", "").upper(),
                "usage": uses, "used_publicly": any(u["public"] for u in uses), "flags": flags, "updated_at": m.updated_at,
            })
        return Response({
            "results": rows,
            "thresholds": {"large_bytes": LARGE_BYTES},
            "notes": [
                "Decorative images get an empty alt attribute on purpose; no text is generated for them.",
                "Uploads are already optimised on upload; the original files are never overwritten here.",
            ],
        })


# ---------------------------------------------------------------------------
# Global settings
# ---------------------------------------------------------------------------

SITE_SEO_FIELDS = ["site_name", "default_seo_title", "default_seo_description", "default_og_image", "google_site_verification", "social_links"]


class SettingsView(APIView):
    permission_classes = [SeoSuperAdminWrite]

    def _payload(self, request):
        site = SiteSettingsSerializer(SiteSettings.load(), context={"request": request}).data
        return {
            "site": {k: site[k] for k in SITE_SEO_FIELDS},
            "seo": SEOGlobalSettingsSerializer(SEOGlobalSettings.load(), context={"request": request}).data,
            "effective_base_url": SEOGlobalSettings.load().base_url,
            "env_site_url": settings.SITE_URL,
            "can_edit": can_seo_admin(request.user),
        }

    def get(self, request):
        return Response(self._payload(request))

    def patch(self, request):
        site_data = {k: v for k, v in (request.data.get("site") or {}).items() if k in SITE_SEO_FIELDS}
        seo_data = dict(request.data.get("seo") or {})
        if "confirm" in request.data:
            seo_data["confirm"] = request.data["confirm"]
        site_s = SiteSettingsSerializer(SiteSettings.load(), data=site_data, partial=True, context={"request": request})
        seo_s = SEOGlobalSettingsSerializer(SEOGlobalSettings.load(), data=seo_data, partial=True, context={"request": request})
        errors = {}
        if not site_s.is_valid():
            errors.update({f"site.{k}": v for k, v in site_s.errors.items()})
        if not seo_s.is_valid():
            if "confirm" in seo_s.errors:
                return _needs_confirmation(str(seo_s.errors["confirm"][0]), [str(seo_s.errors["confirm"][0])])
            errors.update({f"seo.{k}": v for k, v in seo_s.errors.items()})
        if errors:
            raise ValidationError(errors)
        with transaction.atomic():
            site_s.save()
            seo_s.save(updated_by=request.user)
            record(request, AuditLog.Action.UPDATE, "seo-settings", None,
                   {**{f"site.{k}": "updated" for k in site_s.validated_data}, **{f"seo.{k}": "updated" for k in seo_s.validated_data}})
        invalidate_cache()
        return Response(self._payload(request))


# ---------------------------------------------------------------------------
# Bulk export / import
# ---------------------------------------------------------------------------

CSV_COLUMNS = ["path", "seo_title", "meta_description", "canonical_url", "focus_keyword", "secondary_keywords", "og_title", "og_description", "noindex", "nofollow", "notes"]
CSV_FIELD_MAP = {
    "seo_title": "title", "meta_description": "description", "canonical_url": "canonical_url", "focus_keyword": "focus_keyword",
    "secondary_keywords": "secondary_keywords", "og_title": "og_title", "og_description": "og_description",
    "noindex": "noindex", "nofollow": "nofollow", "notes": "notes",
}
CLEAR_TOKEN = "[clear]"
MAX_IMPORT_ROWS = 1000


@api_view(["GET"])
@permission_classes([SeoExport])
def bulk_export(request):
    records = {r.path: r for r in SEOSettings.objects.all()}
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(CSV_COLUMNS + ["page", "type", "status", "workflow_status", "effective_title", "effective_description"])
    ctx = engine.Context()
    for e in engine.build_inventory():
        rec = records.get(e.path)
        meta = engine.effective_meta(e, (rec.live if rec else {}) or {}, ctx)
        g = (lambda f: getattr(rec, f) if rec else "")  # noqa: E731
        writer.writerow([
            e.path, g("title"), g("description"), g("canonical_url"), g("focus_keyword"),
            "; ".join(rec.secondary_keywords) if rec else "", g("og_title"), g("og_description"),
            ("yes" if rec.noindex else "no") if rec else "no", ("yes" if rec.nofollow else "no") if rec else "no", g("notes"),
            e.label, e.kind, e.status, rec.workflow_status if rec else "", meta["title"], meta["description"],
        ])
    response = HttpResponse(out.getvalue(), content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="tavqen-seo-{date.today().isoformat()}.csv"'
    record(request, AuditLog.Action.UPDATE, "seo-import", None, {"exported": True})
    return response


def _parse_bool(value: str) -> bool | None:
    v = value.strip().lower()
    if v in {"yes", "true", "1", "y"}:
        return True
    if v in {"no", "false", "0", "n", ""}:
        return False
    return None


def _plan_import(text: str, mode: str, user) -> dict:
    """Validate a CSV and compute per-row changes without saving anything."""
    if mode not in {"fill_empty", "replace"}:
        raise ValidationError({"mode": "Choose fill_empty or replace."})
    try:
        reader = csv.DictReader(io.StringIO(text.lstrip("﻿")))
        header = [h.strip() for h in (reader.fieldnames or [])]
    except csv.Error as exc:
        raise ValidationError({"file": f"Could not read the CSV: {exc}"}) from exc
    if "path" not in header:
        raise ValidationError({"file": "The CSV needs a “path” column (export first to get the template)."})
    informational = {"page", "type", "status", "workflow_status", "effective_title", "effective_description"}
    unknown = [h for h in header if h and h not in CSV_COLUMNS and h not in informational]
    if unknown:
        raise ValidationError({"file": f"Unknown column(s): {', '.join(unknown)}."})
    publisher = can_seo_publish(user)
    known = {e.path: e for e in engine.build_inventory()}
    records = {r.path: r for r in SEOSettings.objects.all()}
    rows, seen = [], set()
    for n, raw in enumerate(reader, start=2):
        if n - 1 > MAX_IMPORT_ROWS:
            raise ValidationError({"file": f"Import at most {MAX_IMPORT_ROWS} rows at a time."})
        raw = {(k or "").strip(): (v or "").strip() for k, v in raw.items()}
        path = engine.normalize_path(raw.get("path", "")) if raw.get("path") else ""
        row = {"line": n, "path": path, "label": known[path].label if path in known else "", "changes": {}, "errors": [], "skipped": []}
        if not path:
            row["errors"].append("Missing path.")
        elif path not in known:
            row["errors"].append("No page at this path.")
        elif path in seen:
            row["errors"].append("Duplicate path in this file.")
        seen.add(path)
        rec = records.get(path)
        for col, field in CSV_FIELD_MAP.items():
            if col not in raw or row["errors"]:
                continue
            cell = raw[col]
            current = getattr(rec, field) if rec else SEOSettings._meta.get_field(field).get_default()
            if field in {"noindex", "nofollow"}:
                if cell == "":
                    continue
                value = _parse_bool(cell)
                if value is None:
                    row["errors"].append(f"{col}: use yes or no.")
                    continue
            elif field == "secondary_keywords":
                if cell == "":
                    continue
                value = [] if cell == CLEAR_TOKEN else list(dict.fromkeys(s.strip() for s in re.split(r"[;|]", cell) if s.strip()))[:20]
            else:
                if cell == "":
                    continue  # blank cells never change anything
                value = "" if cell == CLEAR_TOKEN else cell
                limit = SEOSettings._meta.get_field(field).max_length
                if limit and len(value) > limit:
                    row["errors"].append(f"{col}: longer than {limit} characters.")
                    continue
                if field == "canonical_url" and value and not re.match(r"^https?://\S+$", value):
                    row["errors"].append(f"{col}: must be a full URL.")
                    continue
            if value == current:
                continue
            if mode == "fill_empty" and current not in ("", [], None, False):
                row["skipped"].append(f"{col} (already has a value)")
                continue
            if field in TECHNICAL_FIELDS and not publisher:
                row["errors"].append(f"{col}: needs SEO publishing permission.")
                continue
            row["changes"][field] = {"from": current, "to": value}
        rows.append(row)
    dupes = Counter(r["changes"]["title"]["to"].lower() for r in rows if "title" in r["changes"] and r["changes"]["title"]["to"])
    for r in rows:
        t = r["changes"].get("title", {}).get("to", "")
        if t and dupes[t.lower()] > 1:
            r.setdefault("warnings", []).append("Same SEO title as another row in this file.")
    return {
        "mode": mode,
        "rows": rows,
        "summary": {
            "rows": len(rows), "with_changes": sum(1 for r in rows if r["changes"] and not r["errors"]),
            "errors": sum(1 for r in rows if r["errors"]),
        },
    }


def _import_text(request) -> str:
    upload = request.FILES.get("file")
    if upload is not None:
        if upload.size > 2 * 1024 * 1024:
            raise ValidationError({"file": "The file is larger than 2 MB."})
        try:
            return upload.read().decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise ValidationError({"file": "Save the CSV as UTF-8."}) from exc
    return str(request.data.get("csv", ""))[: 2 * 1024 * 1024]


class BulkPreviewView(APIView):
    permission_classes = [SeoRead]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        text = _import_text(request)
        plan = _plan_import(text, request.data.get("mode", "fill_empty"), request.user)
        return Response({**plan, "csv": text})


class BulkApplyView(APIView):
    """Re-validates the same CSV on the server and saves the selected rows as
    SEO *drafts* - nothing goes live until it is published."""

    permission_classes = [SeoPublisherWrite]
    parser_classes = [JSONParser]

    def post(self, request):
        if not request.data.get("confirm"):
            raise ValidationError({"confirm": "Review the preview and confirm the import."})
        plan = _plan_import(str(request.data.get("csv", "")), request.data.get("mode", "fill_empty"), request.user)
        selected = {engine.normalize_path(p) for p in request.data.get("paths", [])}
        applied = []
        with transaction.atomic():
            for row in plan["rows"]:
                if row["errors"] or not row["changes"] or (selected and row["path"] not in selected):
                    continue
                rec, created = SEOSettings.objects.get_or_create(path=row["path"], defaults={"created_by": request.user})
                for field, change in row["changes"].items():
                    setattr(rec, field, change["to"])
                rec.workflow_status = SEOSettings.Workflow.NEEDS_REVIEW
                rec.submitted_at = timezone.now()
                rec.updated_by = request.user
                rec.save()
                record(request, AuditLog.Action.UPDATE, "seo-page", rec,
                       {**{k: str(v["to"])[:200] for k, v in row["changes"].items()}, "source": "csv import"})
                applied.append(row["path"])
        record(request, AuditLog.Action.UPDATE, "seo-import", None, {"imported_rows": len(applied), "mode": plan["mode"]})
        return Response({"applied": applied, "count": len(applied)})


# ---------------------------------------------------------------------------
# Search performance
# ---------------------------------------------------------------------------

PROVIDERS = [
    {
        "key": "google_search_console",
        "name": "Google Search Console",
        "connected": False,
        "oauth_available": False,
        "status": "not_connected",
        "summary": "A direct OAuth connection is not built yet. Import Search Console’s own performance export (CSV) below to use real data today.",
        "setup": [
            "Verify the site in Search Console (paste the verification token in SEO settings).",
            "Open Search Console → Performance → Search results, choose the date range, then Export → Download CSV.",
            "Unzip the download and import Queries.csv, Pages.csv and/or Dates.csv here with the same date range.",
            "For a future live connection: a Google Cloud OAuth client with the read-only “webmasters.readonly” scope, "
            "stored as server environment variables. Tokens would be kept on the server only.",
        ],
    },
]
KIND_HEADERS = {"queries": {"top queries", "query", "queries"}, "pages": {"top pages", "page", "pages"}, "dates": {"date"}}


def _num(value: str) -> float:
    v = (value or "").strip().replace(",", "").replace("%", "")
    try:
        return float(v) if v else 0.0
    except ValueError as exc:
        raise ValueError(value) from exc


class PerformanceView(APIView):
    permission_classes = [SeoRead]

    def get(self, request):
        latest = {k: SearchPerformanceImport.objects.filter(kind=k).first() for k in SearchPerformanceImport.Kind.values}
        base = SEOGlobalSettings.load().base_url
        known = {e.path: e.label for e in engine.build_inventory(include_custom=False)}
        data: dict = {"providers": PROVIDERS, "imports": [], "has_data": any(latest.values())}
        for imp in SearchPerformanceImport.objects.select_related("imported_by")[:50]:
            data["imports"].append({
                "id": imp.pk, "kind": imp.kind, "start_date": imp.start_date, "end_date": imp.end_date, "row_count": imp.row_count,
                "source_filename": imp.source_filename, "imported_by": imp.imported_by.email if imp.imported_by else "", "created_at": imp.created_at,
            })
        start = request.query_params.get("start")
        end = request.query_params.get("end")
        if latest["dates"]:
            rows = list(latest["dates"].rows.order_by("key"))
            if start:
                rows = [r for r in rows if r.key >= start]
            if end:
                rows = [r for r in rows if r.key <= end]
            clicks, impressions = sum(r.clicks for r in rows), sum(r.impressions for r in rows)
            data["trend"] = {
                "report": latest["dates"].pk, "start_date": latest["dates"].start_date, "end_date": latest["dates"].end_date,
                "series": [{"date": r.key, "clicks": r.clicks, "impressions": r.impressions, "ctr": r.ctr, "position": r.position} for r in rows],
                "totals": {
                    "clicks": clicks, "impressions": impressions,
                    "ctr": round(100 * clicks / impressions, 2) if impressions else None,
                    "position": round(sum(r.position * r.impressions for r in rows) / impressions, 1) if impressions else None,
                },
            }
        for kind in ("queries", "pages"):
            imp = latest[kind]
            if not imp:
                continue
            rows = []
            for r in imp.rows.all()[:50]:
                item = {"key": r.key, "clicks": r.clicks, "impressions": r.impressions, "ctr": r.ctr, "position": r.position}
                if kind == "pages" and r.key.startswith(base):
                    p = engine.normalize_path(r.key[len(base):])
                    item["path"], item["label"] = p, known.get(p, "")
                rows.append(item)
            data[kind] = {"report": imp.pk, "start_date": imp.start_date, "end_date": imp.end_date, "rows": rows}
        data["compare"] = {}
        for kind in ("pages", "queries"):
            cmp = insights.compare(kind)
            if cmp is None:
                continue
            if kind == "pages":
                for section in ("gaining", "losing"):
                    for row in cmp.get(section, []):
                        if row["key"].startswith(base):
                            row["path"] = engine.normalize_path(row["key"][len(base):])
                            row["label"] = known.get(row["path"], "")
                for row in cmp.get("ctr_opportunities", {}).get("rows", []):
                    if row["key"].startswith(base):
                        row["path"] = engine.normalize_path(row["key"][len(base):])
                        row["label"] = known.get(row["path"], "")
            data["compare"][kind] = cmp
        data["source"] = {"label": "Google Search Console (CSV export imported by the team)",
                          "last_import": data["imports"][0]["created_at"] if data["imports"] else None}
        return Response(data)


class PerformanceImportView(APIView):
    permission_classes = [SeoPublisherWrite]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        kind = request.data.get("kind")
        if kind not in SearchPerformanceImport.Kind.values:
            raise ValidationError({"kind": "Choose queries, pages or dates."})
        try:
            start = date.fromisoformat(str(request.data.get("start_date")))
            end = date.fromisoformat(str(request.data.get("end_date")))
        except ValueError as exc:
            raise ValidationError({"start_date": "Enter the report’s date range (YYYY-MM-DD)."}) from exc
        if start > end:
            raise ValidationError({"end_date": "The end date is before the start date."})
        upload = request.FILES.get("file")
        if upload is None or upload.size > 5 * 1024 * 1024:
            raise ValidationError({"file": "Choose a CSV export up to 5 MB."})
        try:
            text = upload.read().decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise ValidationError({"file": "The file is not UTF-8 text."}) from exc
        reader = csv.reader(io.StringIO(text))
        header = [h.strip().lower() for h in next(reader, [])]
        if len(header) < 5 or header[0] not in KIND_HEADERS[kind] or not {"clicks", "impressions", "ctr", "position"} <= set(header[1:]):
            raise ValidationError({"file": f"This does not look like Search Console’s {kind} export (expected columns like “{sorted(KIND_HEADERS[kind])[0].title()}, Clicks, Impressions, CTR, Position”)."})
        idx = {name: header.index(name) for name in ("clicks", "impressions", "ctr", "position")}
        rows = []
        for n, line in enumerate(reader, start=2):
            if not line or not line[0].strip():
                continue
            try:
                key = line[0].strip()[:500]
                if kind == "dates":
                    date.fromisoformat(key)
                rows.append(SearchPerformanceRow(
                    key=key, clicks=int(_num(line[idx["clicks"]])), impressions=int(_num(line[idx["impressions"]])),
                    ctr=_num(line[idx["ctr"]]), position=_num(line[idx["position"]]),
                ))
            except (ValueError, IndexError) as exc:
                raise ValidationError({"file": f"Line {n} could not be read."}) from exc
            if len(rows) > 50_000:
                raise ValidationError({"file": "The file has too many rows."})
        with transaction.atomic():
            imp = SearchPerformanceImport.objects.create(
                kind=kind, start_date=start, end_date=end, source_filename=upload.name[:200], row_count=len(rows), imported_by=request.user,
            )
            for r in rows:
                r.report = imp
            SearchPerformanceRow.objects.bulk_create(rows, batch_size=1000)
            record(request, AuditLog.Action.CREATE, "seo-import", imp, {"kind": kind, "rows": len(rows), "range": f"{start}..{end}"})
        return Response({"id": imp.pk, "rows": len(rows)}, status=status.HTTP_201_CREATED)

    def delete(self, request, pk: int):
        imp = get_object_or_404(SearchPerformanceImport, pk=pk)
        record(request, AuditLog.Action.DELETE, "seo-import", imp, {"kind": imp.kind})
        imp.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
