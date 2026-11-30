"""Read-only views over data the SEO engine already produces.

Nothing here changes how metadata, audits, sitemaps or robots.txt are
generated: every figure is derived from (a) the engine's live audit/inventory,
(b) saved records (audit runs, issues, SEO records, the audit log) or
(c) imported Search Console exports. Each result says which source it uses.
Definitions of every progress metric are returned with the data (DEFINITIONS)
so the dashboard never shows a number without explaining it.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta

from django.db.models import Count, Q, Sum
from django.utils import timezone

from apps.audit.models import AuditLog
from apps.cms.models import SEOSettings
from apps.media_library.models import MediaAsset

from . import audit, engine, robots
from .models import SEOAuditRun, SEOIssue, SEOTask, SearchPerformanceImport, SearchPerformanceRow, SEOGlobalSettings, Severity

SOURCE_ENGINE = "seo_engine"          # calculated now from CMS data
SOURCE_SAVED = "saved_records"        # audit runs, tracked issues, SEO records, audit log
SOURCE_GSC = "google_search_console_csv"

DEFINITIONS = {
    "pages_reviewed": "SEO records whose changes were approved or published during the period (audit log entries: approve or publish).",
    "pages_optimized": "Published pages that currently have a published, page-specific SEO title and meta description (own values, not fallbacks).",
    "issues_resolved": "Tracked audit issues whose resolution was verified: no longer detected by a saved audit, or confirmed absent by a re-check when a team member marked it resolved.",
    "issues_open": "Tracked audit issues with status Open or In progress.",
    "image_completion": "Images used on published pages that have alt text or are marked decorative ÷ all images used on published pages.",
    "content_audit_completion": "Tracked issues that are resolved or deliberately ignored (with a reason) ÷ all tracked issues.",
    "pending_reviews": "SEO records waiting for a reviewer (Needs review) or approved but not yet published.",
}

OPEN_STATUSES = [SEOIssue.Status.OPEN, SEOIssue.Status.IN_PROGRESS]


def _aware(d: date, end: bool = False) -> datetime:
    return timezone.make_aware(datetime.combine(d, time.max if end else time.min))


# ---------------------------------------------------------------------------
# Needs attention
# ---------------------------------------------------------------------------

ATTENTION_LINKS = {
    "missing_alt": "/admin/seo/images?flag=missing_alt",
    "redirect_loop": "/admin/seo/redirects", "redirect_chain": "/admin/seo/redirects", "redirect_to_missing": "/admin/seo/redirects",
    "schema_warning": "/admin/seo/structured-data",
    "site_noindex": "/admin/seo/settings",
    "orphan_page": "/admin/seo/links",
}


def needs_attention(findings: list[dict], limit_pages: int = 6) -> list[dict]:
    """Live findings grouped by check, most severe first, each with where to fix it."""
    groups: dict[str, list[dict]] = defaultdict(list)
    for f in findings:
        if f["severity"] == Severity.INFO:
            continue  # informational notes are listed in the audit, not as work
        groups[f["code"]].append(f)
    out = []
    for code, items in groups.items():
        meta = audit.CHECKS[code]
        pages = []
        for f in items:
            if all(p["path"] != f["path"] for p in pages):
                pages.append({"path": f["path"], "label": f["page_label"], "admin_url": f["admin_url"]})
        out.append({
            "code": code, "title": meta["title"], "severity": str(meta["severity"]), "category": meta["category"], "fix": meta["fix"],
            "count": len(items), "pages_affected": len(pages), "pages": pages[:limit_pages],
            "link": ATTENTION_LINKS.get(code, f"/admin/seo/audit?code={code}"),
        })
    out.sort(key=lambda g: (audit.SEVERITY_ORDER[g["severity"]], -g["count"]))
    return out


# ---------------------------------------------------------------------------
# Image SEO completion (same rules as the Image SEO screen)
# ---------------------------------------------------------------------------


def image_completion() -> dict:
    from .views import _media_usage  # local import: views imports this module

    usage = _media_usage()
    used_public = [m for m in MediaAsset.objects.filter(pk__in=list(usage)) if any(u["public"] for u in usage[m.pk])]
    done = sum(1 for m in used_public if m.is_decorative or (m.alt_text or "").strip())
    total = len(used_public)
    return {"done": done, "total": total, "percent": round(100 * done / total) if total else None, "source": SOURCE_ENGINE}


# ---------------------------------------------------------------------------
# Progress
# ---------------------------------------------------------------------------


def page_completeness(entry, live: dict, meta: dict) -> dict:
    """Checklist from fields that already exist; nothing new is stored."""
    checks = [
        ("own_title", "Page-specific SEO title", bool(live.get("title") or (entry.default_title_source or "").endswith("SEO title field"))),
        ("own_description", "Own meta description", bool(live.get("description") or entry.default_description)),
        ("focus_keyword", "Target query recorded", bool(live.get("focus_keyword"))),
        ("indexable", "Indexable", not meta["directives"]["noindex"]),
    ]
    if entry.kind != "page":
        checks.append(("social_image", "Page-specific social image", meta["sources"].get("image") not in {"Site default social image", "Built-in brand image"}))
    missing = [label for key, label, ok in checks if not ok]
    return {"done": len(checks) - len(missing), "total": len(checks), "missing": missing}


def progress(findings: list[dict], inventory, metas: dict, days: int = 30) -> dict:
    since = timezone.now() - timedelta(days=days)
    records = {r.path: r for r in SEOSettings.objects.all()}
    public = [e for e in inventory if e.public]
    optimized = 0
    for e in public:
        live = (records[e.path].live or {}) if e.path in records else {}
        if live.get("title") and live.get("description"):
            optimized += 1
    statuses = dict(SEOIssue.objects.values_list("status").annotate(n=Count("pk")))
    total_issues = sum(statuses.values())
    closed = statuses.get(SEOIssue.Status.RESOLVED, 0) + statuses.get(SEOIssue.Status.IGNORED, 0)
    reviewed = (AuditLog.objects.filter(resource="seo-page", created_at__gte=since)
                .filter(Q(action=AuditLog.Action.PUBLISH) | Q(changes__workflow="approve")).values("object_id").distinct().count())
    runs = list(SEOAuditRun.objects.filter(finished_at__isnull=False).order_by("-started_at")[:12])
    return {
        "period_days": days,
        "pages_optimized": {"done": optimized, "total": len(public)},
        "pages_reviewed": reviewed,
        "issues_resolved": SEOIssue.objects.filter(status=SEOIssue.Status.RESOLVED, resolved_at__gte=since).count(),
        "issues_resolved_total": statuses.get(SEOIssue.Status.RESOLVED, 0),
        "issues_open": statuses.get(SEOIssue.Status.OPEN, 0) + statuses.get(SEOIssue.Status.IN_PROGRESS, 0),
        "issues_by_status": {s: statuses.get(s, 0) for s in SEOIssue.Status.values},
        "content_audit_completion": {"done": closed, "total": total_issues, "percent": round(100 * closed / total_issues) if total_issues else None},
        "pending_reviews": SEOSettings.objects.filter(workflow_status__in=[SEOSettings.Workflow.NEEDS_REVIEW, SEOSettings.Workflow.APPROVED]).count(),
        "audit_trend": [
            {"id": r.pk, "finished_at": r.finished_at, "pages_scanned": r.pages_scanned,
             **{s: (r.counts or {}).get(s, 0) for s in Severity.values}}
            for r in reversed(runs)
        ],
        "definitions": DEFINITIONS,
        "source": SOURCE_SAVED,
    }


def my_work(user) -> dict:
    today = timezone.localdate()
    tasks = SEOTask.objects.filter(assigned_to=user).exclude(status=SEOTask.Status.COMPLETED)
    return {
        "tasks_open": tasks.count(),
        "tasks_overdue": tasks.filter(due_date__lt=today).count(),
        "tasks_in_review": SEOTask.objects.filter(status=SEOTask.Status.IN_REVIEW).count(),
        "issues_assigned": SEOIssue.objects.filter(assigned_to=user, status__in=OPEN_STATUSES).count(),
        "pages_assigned": SEOSettings.objects.filter(assigned_to=user).count(),
        "next_tasks": [
            {"id": t.pk, "title": t.title, "status": t.status, "status_label": t.get_status_display(), "due_date": t.due_date,
             "overdue": bool(t.due_date and t.due_date < today), "path": t.path}
            for t in tasks.order_by("due_date", "-created_at")[:5]
        ],
    }


def technical_notes(public_paths: list[str]) -> list[dict]:
    """Robots.txt rules that block published pages (reuses the existing validator)."""
    base = SEOGlobalSettings.load().base_url
    active = robots.active_version()
    content = active.content if active else robots.default_robots(base)
    result = robots.validate_robots(content, public_paths)
    return [{"level": "error", "message": m} for m in result.get("errors", [])] + [{"level": "warning", "message": m} for m in result.get("warnings", [])]


def data_sources() -> dict:
    latest_import = SearchPerformanceImport.objects.order_by("-created_at").first()
    latest_run = SEOAuditRun.objects.filter(finished_at__isnull=False).first()
    return {
        "engine": {"label": "SEO Engine (live)", "detail": "Calculated now from published CMS content and settings."},
        "saved_audit": {"label": "Saved audits", "last": latest_run.finished_at if latest_run else None},
        "search_console": {
            "label": "Google Search Console (CSV import)", "connected": False,
            "last_import": latest_import.created_at if latest_import else None,
            "latest_period_end": SearchPerformanceImport.objects.order_by("-end_date").values_list("end_date", flat=True).first(),
        },
        "unavailable": [
            "Google’s actual index and crawl status (needs Search Console; a local check cannot prove indexing).",
            "Live rankings beyond imported reports, page speed and external backlinks.",
        ],
    }


# ---------------------------------------------------------------------------
# Search performance comparison (imported data only)
# ---------------------------------------------------------------------------


def _row_map(imp: SearchPerformanceImport) -> dict[str, SearchPerformanceRow]:
    return {r.key: r for r in imp.rows.all()}


def compare(kind: str, current: SearchPerformanceImport | None = None, previous: SearchPerformanceImport | None = None, limit: int = 10) -> dict | None:
    """Latest import vs the import of the same kind before it. Only keys present in the files are compared."""
    imports = list(SearchPerformanceImport.objects.filter(kind=kind).order_by("-end_date", "-created_at"))
    current = current or (imports[0] if imports else None)
    if current is None:
        return None
    if previous is None:
        previous = next((i for i in imports if i.pk != current.pk and i.end_date < current.start_date), None)
        previous = previous or next((i for i in imports if i.pk != current.pk and i.end_date <= current.end_date and i.start_date != current.start_date), None)
    cur = _row_map(current)
    period = {"current": {"id": current.pk, "start_date": current.start_date, "end_date": current.end_date}}
    out: dict = {"kind": kind, "periods": period, "source": SOURCE_GSC}
    # CTR opportunities: visible (many impressions, ranking in the top 20) but rarely clicked.
    rows = [r for r in cur.values() if r.impressions > 0]
    if rows:
        ctrs = sorted(r.ctr for r in rows)
        median = ctrs[len(ctrs) // 2]
        min_impr = max(50, sorted(r.impressions for r in rows)[len(rows) // 2])
        opps = [r for r in rows if r.impressions >= min_impr and r.ctr <= median and 0 < r.position <= 20]
        out["ctr_opportunities"] = {
            "rule": f"At least {min_impr} impressions (the median for this report, minimum 50), CTR at or below the report median ({median:.2f}%), average position 1-20.",
            "rows": [{"key": r.key, "clicks": r.clicks, "impressions": r.impressions, "ctr": r.ctr, "position": r.position}
                     for r in sorted(opps, key=lambda r: -r.impressions)[:limit]],
        }
    if previous is None:
        out["note"] = "Import an earlier report of the same type to compare periods."
        return out
    prev = _row_map(previous)
    period["previous"] = {"id": previous.pk, "start_date": previous.start_date, "end_date": previous.end_date}
    changes = []
    for key in set(cur) | set(prev):
        c, p = cur.get(key), prev.get(key)
        changes.append({
            "key": key,
            "clicks": c.clicks if c else 0, "clicks_prev": p.clicks if p else 0,
            "impressions": c.impressions if c else 0, "impressions_prev": p.impressions if p else 0,
            "position": c.position if c else None, "position_prev": p.position if p else None,
            "new": p is None, "gone": c is None,
        })
    for ch in changes:
        ch["impressions_delta"] = ch["impressions"] - ch["impressions_prev"]
        ch["clicks_delta"] = ch["clicks"] - ch["clicks_prev"]
    out["gaining"] = sorted([c for c in changes if c["impressions_delta"] > 0], key=lambda c: -c["impressions_delta"])[:limit]
    out["losing"] = sorted([c for c in changes if c["impressions_delta"] < 0], key=lambda c: c["impressions_delta"])[:limit]
    totals = lambda m: {"clicks": sum(r.clicks for r in m.values()), "impressions": sum(r.impressions for r in m.values())}  # noqa: E731
    out["totals"] = {"current": totals(cur), "previous": totals(prev)}
    out["note"] = "Totals add up the rows in each exported file, which Search Console limits to its top rows; use Dates.csv for site totals."
    return out


# ---------------------------------------------------------------------------
# Internal linking overview
# ---------------------------------------------------------------------------

MANY_OUTBOUND = 40


def link_overview() -> dict:
    ctx = engine.Context()
    inventory = engine.build_inventory(include_custom=False)
    graph = engine.link_graph(inventory, ctx)
    lives = {r.path: (r.live or {}) for r in SEOSettings.objects.only("path", "live")}
    rows = []
    for e in inventory:
        if not e.public:
            continue
        inbound, outbound = graph["inbound"].get(e.path, []), graph["outbound"].get(e.path, [])
        site_wide = sum(1 for link in inbound if link["from"] == "*")
        suggestions = engine.related_suggestions(e, inventory)
        linked = {link["to"] for link in outbound}
        rows.append({
            "path": e.path, "label": e.label, "kind": e.kind, "kind_label": e.kind_label,
            "inbound": len(inbound), "inbound_site_wide": site_wide, "inbound_pages": len({link["from"] for link in inbound if link["from"] != "*"}),
            "outbound": len(outbound), "broken": sum(1 for b in graph["broken"] if b["from"] == e.path),
            "orphan": e.path != "/" and not inbound and not lives.get(e.path, {}).get("noindex"),
            "many_outbound": len(outbound) > MANY_OUTBOUND,
            "suggestions": [s for s in suggestions if s["path"] not in linked][:5],
        })
    rows.sort(key=lambda r: (not r["orphan"], r["inbound"], r["path"]))
    return {
        "pages": rows,
        "summary": {
            "pages": len(rows), "orphans": sum(1 for r in rows if r["orphan"]),
            "few_inbound": sum(1 for r in rows if 0 < r["inbound"] <= 1), "many_outbound": sum(1 for r in rows if r["many_outbound"]),
            "broken_links": len(graph["broken"]),
        },
        "rules": [
            "Links are read from structured CMS fields: navigation, hero and section buttons, listings and related records. Page body text on this site is plain text without links.",
            "“Site-wide” links come from the header or footer navigation and appear on every page.",
            f"“Many outgoing links” means more than {MANY_OUTBOUND} links from one page.",
            "Suggestions come from real relationships (related products, same category, delivering service). Nothing is inserted automatically.",
        ],
        "source": SOURCE_ENGINE,
    }


# ---------------------------------------------------------------------------
# Period report
# ---------------------------------------------------------------------------


def report(start: date, end: date, findings: list[dict], inventory, metas: dict) -> dict:
    s, e = _aware(start), _aware(end, end=True)
    detected = SEOIssue.objects.filter(first_seen__range=(s, e))
    resolved = SEOIssue.objects.filter(status=SEOIssue.Status.RESOLVED, resolved_at__range=(s, e))
    runs = list(SEOAuditRun.objects.filter(finished_at__range=(s, e)).order_by("started_at"))
    page_log = AuditLog.objects.filter(resource="seo-page", created_at__range=(s, e))
    published = page_log.filter(action=AuditLog.Action.PUBLISH)
    imports = SearchPerformanceImport.objects.filter(start_date__lte=end, end_date__gte=start).order_by("kind", "-end_date")
    gsc = []
    for imp in imports:
        agg = imp.rows.aggregate(clicks=Sum("clicks"), impressions=Sum("impressions"))
        gsc.append({"kind": imp.kind, "start_date": imp.start_date, "end_date": imp.end_date, "rows": imp.row_count,
                    "clicks": agg["clicks"] or 0, "impressions": agg["impressions"] or 0, "imported_at": imp.created_at})
    idx = [p for p, m in metas.items() if not m["directives"]["noindex"]]
    links = link_overview()["summary"]
    tasks_done = SEOTask.objects.filter(status=SEOTask.Status.COMPLETED, completed_at__range=(s, e))
    return {
        "period": {"start": start, "end": end},
        "generated_at": timezone.now(),
        "health_now": audit.health_score(findings, len(idx)),
        "severity_now": dict(Counter(str(f["severity"]) for f in findings)),
        "audit_runs": {"count": len(runs),
                       "first": {"finished_at": runs[0].finished_at, "counts": runs[0].counts} if runs else None,
                       "last": {"finished_at": runs[-1].finished_at, "counts": runs[-1].counts} if runs else None},
        "issues_detected": detected.count(),
        "issues_detected_by_severity": dict(detected.values_list("severity").annotate(n=Count("pk"))),
        "issues_resolved": resolved.count(),
        "issues_resolved_list": [
            {"code": i.code, "title": audit.CHECKS.get(i.code, {}).get("title", i.code), "path": i.path, "resolved_at": i.resolved_at,
             "verified": bool((i.details or {}).get("auto_resolved") or (i.details or {}).get("verified"))}
            for i in resolved.order_by("-resolved_at")[:50]
        ],
        "issues_outstanding": SEOIssue.objects.filter(status__in=OPEN_STATUSES).count(),
        "pages_published": published.values("object_id").distinct().count(),
        "seo_changes": page_log.count(),
        "recent_changes": [
            {"at": h.created_at, "actor": h.actor_email, "action": h.get_action_display(), "object": h.object_repr}
            for h in page_log.order_by("-created_at")[:25]
        ],
        "tasks_completed": tasks_done.count(),
        "image_seo": image_completion(),
        "internal_links": links,
        "search_console": gsc,
        "sources": {
            "health_now": SOURCE_ENGINE, "audit_runs": SOURCE_SAVED, "issues": SOURCE_SAVED, "pages_published": SOURCE_SAVED,
            "image_seo": SOURCE_ENGINE, "internal_links": SOURCE_ENGINE, "search_console": SOURCE_GSC,
        },
        "notes": [
            "Health, image SEO and internal links describe the site now, not at the start of the period.",
            "Search Console figures are the sums of the imported files that overlap the period; exports list only Google’s top rows.",
        ],
    }

