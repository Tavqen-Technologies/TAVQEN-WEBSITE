"""
Content and technical SEO audit.

Every check below inspects real data the CMS controls. The audit does not
fetch pages over the network, so it cannot check external links, page speed
or what Google has actually indexed - those are reported as limitations,
never guessed.

Categories make clear what a finding is:
  validation - a configuration error the CMS can detect with certainty
  technical  - crawling/indexing behaviour of the generated site
  editorial  - writing guidance; judgement calls, not ranking rules
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import date

from django.db import transaction
from django.utils import timezone

from apps.cms.models import SEOSettings

from . import engine
from .models import RedirectRule, SEOAuditRun, SEOIssue, Severity
from .redirects import destination_path

# code -> metadata shown in the CMS next to each finding.
CHECKS: dict[str, dict] = {
    "noindex_published": {
        "severity": Severity.CRITICAL, "category": "technical", "title": "Published page is marked noindex",
        "why": "Search engines will drop this page from their results even though it is public.",
        "fix": "If this is not intentional, turn indexing back on in Page optimization → Indexing.",
    },
    "site_noindex": {
        "severity": Severity.CRITICAL, "category": "technical", "title": "Indexing is disabled for the whole site",
        "why": "Every page carries noindex. This is only appropriate for a staging copy.",
        "fix": "Turn off “Discourage indexing” in SEO settings.",
    },
    "canonical_invalid": {
        "severity": Severity.CRITICAL, "category": "validation", "title": "Invalid canonical URL",
        "why": "A malformed canonical is ignored or can point search engines at the wrong address.",
        "fix": "Use a full https:// address, or clear the field to use the page’s own URL automatically.",
    },
    "canonical_target_missing": {
        "severity": Severity.CRITICAL, "category": "technical", "title": "Canonical points to a page that is not available",
        "why": "The canonical target is not a published, indexable page on this site, so the signal is wasted or harmful.",
        "fix": "Point the canonical at a live page or clear it.",
    },
    "missing_description": {
        "severity": Severity.CRITICAL, "category": "validation", "title": "Published page has no meta description",
        "why": "Without any description the site falls back to nothing, and search engines pick arbitrary text.",
        "fix": "Write a meta description in Page optimization, or fill the content’s summary.",
    },
    "duplicate_title": {
        "severity": Severity.WARNING, "category": "technical", "title": "Duplicate search title",
        "why": "Several pages share the same title, which makes it hard for people (and search engines) to tell them apart.",
        "fix": "Give each page a title that describes what is unique about it.",
    },
    "duplicate_description": {
        "severity": Severity.WARNING, "category": "technical", "title": "Duplicate meta description",
        "why": "Repeated descriptions are usually the site default leaking onto pages without their own.",
        "fix": "Write a description specific to this page.",
    },
    "missing_alt": {
        "severity": Severity.WARNING, "category": "validation", "title": "Image without alt text",
        "why": "Screen-reader users get no description and image search has no context.",
        "fix": "Add alt text in Image SEO, or mark the image decorative if it carries no information.",
    },
    "broken_internal_link": {
        "severity": Severity.WARNING, "category": "technical", "title": "Broken internal link",
        "why": "A button or menu link points to an address with no published page.",
        "fix": "Update the link, publish the target page, or add a redirect.",
    },
    "link_to_redirect": {
        "severity": Severity.IMPROVEMENT, "category": "technical", "title": "Internal link points to a redirect",
        "why": "Visitors take an extra hop; linking to the final address is faster and cleaner.",
        "fix": "Change the link to the redirect’s destination.",
    },
    "redirect_loop": {
        "severity": Severity.CRITICAL, "category": "validation", "title": "Redirect loop",
        "why": "Browsers stop with an error and the URL cannot be crawled.",
        "fix": "Edit or deactivate one of the redirects in the loop.",
    },
    "redirect_chain": {
        "severity": Severity.WARNING, "category": "technical", "title": "Redirect chain",
        "why": "Each extra hop slows visitors down and can stop crawlers following the chain.",
        "fix": "Use “Flatten chains” in Redirect manager.",
    },
    "redirect_to_missing": {
        "severity": Severity.WARNING, "category": "technical", "title": "Redirect to a missing page",
        "why": "The redirect sends visitors to an address with no published page.",
        "fix": "Point the redirect to a live page, or use 410 if the content is gone for good.",
    },
    "missing_social_image": {
        "severity": Severity.IMPROVEMENT, "category": "editorial", "title": "No page-specific social image",
        "why": "Shares of this page show the generic site image instead of something recognisable.",
        "fix": "Add a cover image to the content or choose a social image in Page optimization.",
    },
    "missing_h1": {
        "severity": Severity.WARNING, "category": "validation", "title": "Page has no main heading (H1)",
        "why": "The page’s H1 comes from the hero title, which is empty.",
        "fix": "Fill the hero title in Pages & sections.",
    },
    "empty_heading": {
        "severity": Severity.IMPROVEMENT, "category": "validation", "title": "Empty heading in page text",
        "why": "A heading line with no text is announced to screen readers as an empty heading.",
        "fix": "Remove the empty “#” line or add heading text.",
    },
    "missing_seo_title": {
        "severity": Severity.IMPROVEMENT, "category": "editorial", "title": "No dedicated SEO title",
        "why": "The page uses its plain name as the search title. A descriptive title usually earns more clicks.",
        "fix": "Write an SEO title that says what the page offers.",
    },
    "title_short": {
        "severity": Severity.IMPROVEMENT, "category": "editorial", "title": "Very short title",
        "why": "Short titles rarely tell searchers enough to choose this result.",
        "fix": "Describe the page more specifically.",
    },
    "title_long": {
        "severity": Severity.IMPROVEMENT, "category": "editorial", "title": "Long title may be shortened in results",
        "why": "Search engines truncate long titles by pixel width; the end may not be visible.",
        "fix": "Put the most important words first. This is guidance, not a hard limit.",
    },
    "description_short": {
        "severity": Severity.IMPROVEMENT, "category": "editorial", "title": "Very short meta description",
        "why": "A short description gives searchers little reason to click.",
        "fix": "Summarise what the visitor will find on the page in a sentence or two.",
    },
    "description_long": {
        "severity": Severity.IMPROVEMENT, "category": "editorial", "title": "Long meta description may be shortened",
        "why": "Search engines usually show around 150-160 characters on desktop.",
        "fix": "Keep the key message near the start. This is guidance, not a hard limit.",
    },
    "orphan_page": {
        "severity": Severity.IMPROVEMENT, "category": "technical", "title": "No internal links point to this page",
        "why": "Pages without internal links are harder for visitors and crawlers to find.",
        "fix": "Link to it from navigation, a related page or a section button.",
    },
    "unclear_slug": {
        "severity": Severity.IMPROVEMENT, "category": "editorial", "title": "Unclear URL slug",
        "why": "Slugs like “item-2” or long strings of numbers say nothing about the page.",
        "fix": "Use a short descriptive slug (a redirect from the old URL can be created when you change it).",
    },
    "job_expired": {
        "severity": Severity.WARNING, "category": "technical", "title": "Closed job is still published",
        "why": "Expired job postings should be removed so they stop appearing in job search.",
        "fix": "Unpublish or archive the job opening, or update its closing date.",
    },
    "schema_warning": {
        "severity": Severity.INFO, "category": "technical", "title": "Structured data note",
        "why": "The generated or custom JSON-LD has a gap that may limit rich results.",
        "fix": "See the note; add only information that is true and visible on the page.",
    },
    "canonical_elsewhere": {
        "severity": Severity.INFO, "category": "technical", "title": "Canonical points to another page",
        "why": "This page asks search engines to index a different URL instead, so it is left out of the sitemap.",
        "fix": "Fine if intentional (e.g. duplicate content). Otherwise clear the canonical.",
    },
    "missing_focus_keyword": {
        "severity": Severity.INFO, "category": "editorial", "title": "No target query planned",
        "why": "The team has not recorded which search the page is meant to answer. Used for planning only.",
        "fix": "Add a focus query in Page optimization.",
    },
}

SEVERITY_ORDER = {Severity.CRITICAL: 0, Severity.WARNING: 1, Severity.IMPROVEMENT: 2, Severity.INFO: 3}
TITLE_SHORT, TITLE_LONG, DESC_SHORT, DESC_LONG = 15, 65, 50, 170
UNCLEAR_SLUG = re.compile(r"^(item|untitled|page|new)(-\d+)?$|^\d+$|-\d+$")
URL_RE = re.compile(r"^https?://[^\s/$.?#].[^\s]*$", re.I)


def finding(code: str, entry: engine.Entry | None, message: str, *, path: str | None = None, extra: str = "", details: dict | None = None) -> dict:
    meta = CHECKS[code]
    return {
        "key": f"{code}:{path or (entry.path if entry else '')}{':' + extra if extra else ''}",
        "code": code,
        "severity": meta["severity"],
        "category": meta["category"],
        "title": meta["title"],
        "path": path or (entry.path if entry else ""),
        "page_label": entry.label if entry else (path or ""),
        "page_kind": entry.kind if entry else "redirect",
        "page_status": entry.status if entry else "",
        "admin_url": entry.admin_url if entry else "",
        "message": message[:400],
        "details": details or {},
    }


def run_checks(ctx: engine.Context | None = None) -> dict:
    """Run every check against current data. Returns findings and page metrics."""
    ctx = ctx or engine.Context()
    inventory = engine.build_inventory()
    records = {r.path: r for r in SEOSettings.objects.all()}
    graph = engine.link_graph(inventory, ctx)
    out: list[dict] = []
    metas: dict[str, dict] = {}
    public = [e for e in inventory if e.public]
    public_paths = {e.path for e in public}

    if ctx.g.discourage_indexing:
        out.append(finding("site_noindex", None, "SEO settings → “Discourage indexing” is on.", path="/"))

    for e in public:
        rec = records.get(e.path)
        live = dict(rec.live) if rec and rec.live else {}
        meta = engine.effective_meta(e, live, ctx)
        metas[e.path] = meta
        if live.get("noindex"):
            out.append(finding("noindex_published", e, f"{e.label} is published but carries noindex."))
        canonical = (live.get("canonical_url") or "").strip()
        if canonical:
            if not URL_RE.match(canonical):
                out.append(finding("canonical_invalid", e, f"“{canonical}” is not a valid absolute URL."))
            elif not meta["canonical_is_self"]:
                own = canonical.startswith(ctx.base)
                target = engine.normalize_path(canonical[len(ctx.base):]) if own else None
                if own and target not in public_paths:
                    out.append(finding("canonical_target_missing", e, f"Canonical {canonical} is not a published page."))
                else:
                    out.append(finding("canonical_elsewhere", e, f"Canonical points to {canonical}."))
        has_own_description = bool(live.get("description") or e.default_description)
        if not meta["description"]:
            out.append(finding("missing_description", e, f"{e.label} has no description at all."))
        elif not has_own_description:
            out.append(finding("duplicate_description", e, f"{e.label} uses the site default description.", extra="default"))
        if not (live.get("title") or (e.default_title_source or "").endswith("SEO title field")):
            out.append(finding("missing_seo_title", e, f"Search title falls back to “{meta['raw_title'] or meta['title']}”."))
        raw_len = len(meta["title"])
        if raw_len < TITLE_SHORT:
            out.append(finding("title_short", e, f"“{meta['title']}” is {raw_len} characters."))
        elif raw_len > TITLE_LONG:
            out.append(finding("title_long", e, f"Title is {raw_len} characters."))
        d_len = len(meta["description"])
        if 0 < d_len < DESC_SHORT:
            out.append(finding("description_short", e, f"Description is {d_len} characters."))
        elif d_len > DESC_LONG:
            out.append(finding("description_long", e, f"Description is {d_len} characters."))
        if e.kind != "page" and meta["sources"].get("image") in {"Site default social image", "Built-in brand image"}:
            out.append(finding("missing_social_image", e, "Shares use the generic site image."))
        if not (e.h1 or "").strip():
            out.append(finding("missing_h1", e, f"{e.label} has an empty hero title."))
        if e.kind == "legal":
            body = e.obj.body or ""
            if any(line.strip() in {"#", "##", "###"} for line in body.splitlines()):
                out.append(finding("empty_heading", e, "The text contains a heading line without words."))
        if e.kind != "page" and e.slug and UNCLEAR_SLUG.search(e.slug):
            out.append(finding("unclear_slug", e, f"Slug “{e.slug}” is not descriptive."))
        for img in e.images:
            if img and not img.is_decorative and not (img.alt_text or "").strip():
                out.append(finding("missing_alt", e, f"“{img}” has no alt text.", extra=str(img.pk), details={"media_id": img.pk}))
        if e.kind == "job" and e.obj.closes_on and e.obj.closes_on < date.today():
            out.append(finding("job_expired", e, f"Closed on {e.obj.closes_on.isoformat()} but still published."))
        if e.path != "/" and not graph["inbound"].get(e.path) and not live.get("noindex"):
            out.append(finding("orphan_page", e, f"No navigation item, button or listing links to {e.path}."))
        if not (rec and rec.focus_keyword):
            out.append(finding("missing_focus_keyword", e, "No focus query recorded."))
        sd = engine.structured_data(e, meta, live, ctx)
        for i, w in enumerate(sd["warnings"]):
            if "not eligible for software rich results" in w:
                continue  # expected and explained on the Structured data page
            out.append(finding("schema_warning", e, w, extra=str(i)))

    # Duplicates across indexable pages (own titles/descriptions only).
    for field, code in (("title", "duplicate_title"), ("description", "duplicate_description")):
        groups: dict[str, list[str]] = defaultdict(list)
        for path, meta in metas.items():
            if meta["directives"]["noindex"] or not meta["canonical_is_self"]:
                continue
            value = meta[field].strip().lower()
            if value:
                groups[value].append(path)
        for value, paths in groups.items():
            if len(paths) < 2:
                continue
            for p in paths:
                e = next(x for x in public if x.path == p)
                others = [o for o in paths if o != p]
                if code == "duplicate_description" and any(f["key"] == f"duplicate_description:{p}:default" for f in out):
                    continue
                out.append(finding(code, e, f"Same {field} as {', '.join(others[:4])}.", details={"paths": others}))

    by_path = {e.path: e for e in inventory}
    for link in graph["broken"]:
        src_entry = by_path.get(link["from"])
        label = link["from_label"]
        out.append({
            **finding("broken_internal_link", src_entry, f"{link['where']} on {label} links to {link['to']} ({link['reason']}).",
                      path=link["from"] if link["from"] != "*" else link["to"], extra=f"{link['where']}->{link['to']}",
                      details={"target": link["to"], "where": link["where"]}),
            "admin_url": link["edit_url"],
            "page_label": label,
        })
    for link in graph["to_redirect"]:
        src_entry = by_path.get(link["from"])
        out.append({
            **finding("link_to_redirect", src_entry, f"{link['where']} links to {link['to']}, which redirects to {link['redirect_to']}.",
                      path=link["from"] if link["from"] != "*" else link["to"], extra=f"{link['where']}->{link['to']}"),
            "admin_url": link["edit_url"],
            "page_label": link["from_label"],
        })

    out += redirect_findings(public_paths)
    out.sort(key=lambda f: (SEVERITY_ORDER[f["severity"]], f["path"]))
    return {"findings": out, "inventory": inventory, "metas": metas, "graph": graph}


def redirect_findings(public_paths: set[str]) -> list[dict]:
    rules = {r.source_path: r for r in RedirectRule.objects.filter(is_active=True)}
    out = []
    for src, rule in rules.items():
        if rule.redirect_type == RedirectRule.Type.GONE:
            continue
        hops, seen, current, loop = [], {src}, destination_path(rule.destination), False
        while current is not None and current in rules and len(hops) <= 15:
            if current in seen:
                loop = True
                break
            seen.add(current)
            hops.append(current)
            nxt = rules[current]
            if nxt.redirect_type == RedirectRule.Type.GONE:
                current = None
                break
            current = destination_path(nxt.destination)
        base = {"admin_url": "/admin/seo/redirects", "page_label": src, "page_kind": "redirect"}
        if loop:
            out.append({**finding("redirect_loop", None, f"{src} → {' → '.join(hops)} loops back.", path=src), **base})
        elif hops:
            out.append({**finding("redirect_chain", None, f"{src} → {' → '.join(hops)} ({len(hops) + 1} hops).", path=src), **base})
        elif current is not None and current not in public_paths:
            out.append({**finding("redirect_to_missing", None, f"{src} → {current}, which is not a published page.", path=src), **base})
    return out


def health_score(findings: list[dict], indexable_count: int) -> dict:
    """Share of indexable published pages with no critical or warning finding.
    A transparent site-hygiene measure - not a prediction of rankings."""
    flagged = {f["path"] for f in findings if f["severity"] in {Severity.CRITICAL, Severity.WARNING} and f["page_kind"] != "redirect"}
    clean = max(indexable_count - len(flagged), 0)
    score = round(100 * clean / indexable_count) if indexable_count else None
    return {
        "score": score,
        "clean_pages": clean,
        "indexable_pages": indexable_count,
        "formula": "Indexable published pages with no critical or warning finding ÷ all indexable published pages × 100.",
    }


@transaction.atomic
def persist(findings: list[dict], user=None, pages_scanned: int = 0) -> SEOAuditRun:
    now = timezone.now()
    run = SEOAuditRun.objects.create(triggered_by=user if getattr(user, "is_authenticated", False) else None, pages_scanned=pages_scanned)
    seen = set()
    existing = {i.key: i for i in SEOIssue.objects.all()}
    for f in findings:
        seen.add(f["key"])
        issue = existing.get(f["key"])
        values = {
            "code": f["code"], "severity": f["severity"], "path": f["path"][:300], "page_label": f["page_label"][:200],
            "page_kind": f["page_kind"], "page_status": f["page_status"], "message": f["message"],
            "details": {**f["details"], "admin_url": f["admin_url"]}, "last_seen": now,
        }
        if issue is None:
            SEOIssue.objects.create(key=f["key"][:400], **values)
            continue
        for k, v in values.items():
            setattr(issue, k, v)
        if issue.status == SEOIssue.Status.RESOLVED:  # it came back
            issue.status, issue.resolved_at = SEOIssue.Status.OPEN, None
        issue.save()
    # Anything open that is no longer detected has been fixed.
    for key, issue in existing.items():
        if key not in seen and issue.status in {SEOIssue.Status.OPEN, SEOIssue.Status.IN_PROGRESS}:
            issue.status, issue.resolved_at = SEOIssue.Status.RESOLVED, now
            issue.details = {**issue.details, "auto_resolved": True}
            issue.save(update_fields=["status", "resolved_at", "details", "updated_at"])
    counts: dict[str, int] = defaultdict(int)
    for f in findings:
        counts[f["severity"]] += 1
    run.counts = dict(counts)
    run.finished_at = timezone.now()
    run.save(update_fields=["counts", "finished_at"])
    return run
