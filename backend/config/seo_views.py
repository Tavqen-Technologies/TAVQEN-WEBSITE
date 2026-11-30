"""Server-rendered SEO surfaces: robots.txt, sitemap.xml and index.html with
per-route metadata, so crawlers and social previews see real tags without
executing JavaScript.

All values come from apps.seo.engine (the same code the CMS previews and the
React app's /api/v1/seo/resolve/ use), so the HTML, the CMS and the client
never disagree.
"""

from __future__ import annotations

import html
import re
from functools import lru_cache

from django.conf import settings
from django.http import Http404, HttpResponse
from django.views.decorators.cache import cache_control
from django.views.decorators.http import require_GET

from apps.core.permissions import is_cms_user
from apps.seo import engine, robots
from apps.seo.models import SEOGlobalSettings
from apps.seo.views import resolve_public

ROUTE_PAGE_KEYS = engine.ROUTE_PAGE_KEYS  # kept for backwards compatibility


@require_GET
@cache_control(max_age=900, public=True)
def robots_txt(request):
    base = SEOGlobalSettings.load().base_url
    return HttpResponse(robots.served_robots(base), content_type="text/plain; charset=utf-8")


@require_GET
@cache_control(max_age=900, public=True)
def sitemap_xml(request):
    included, _excluded = engine.sitemap_entries()
    body = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for row in included:
        lastmod = f"<lastmod>{row['lastmod']}</lastmod>" if row["lastmod"] else ""
        body.append(f"  <url><loc>{html.escape(row['loc'])}</loc>{lastmod}</url>")
    body.append("</urlset>")
    return HttpResponse("\n".join(body), content_type="application/xml; charset=utf-8")


def resolve_meta(path: str, preview: bool = False) -> dict:
    """Metadata for a path (live SEO only). See apps.seo.views.resolve_public."""
    return resolve_public(path, preview=preview)


@lru_cache(maxsize=1)
def _index_template(mtime: float) -> str:
    return (settings.FRONTEND_DIST / "index.html").read_text(encoding="utf-8")


GA_ID = re.compile(r"^G-[A-Z0-9]{4,15}$")


def head_tags(meta: dict) -> list[str]:
    e = lambda v: html.escape(str(v or ""), quote=True)  # noqa: E731
    og, tw = meta["og"], meta["twitter"]
    # data-seo="server" lets the React app replace these tags instead of duplicating them.
    a = 'data-seo="server"'
    tags = [
        f"<title {a}>{e(meta['title'])}</title>",
        f'<meta {a} name="description" content="{e(meta["description"])}" />',
        # A "not found" response has no canonical address.
        *([f'<link {a} rel="canonical" href="{e(meta["canonical"])}" />'] if meta.get("status") != 404 else []),
        f'<meta {a} name="robots" content="{e(meta["robots"])}" />',
        f'<meta {a} property="og:title" content="{e(og["title"])}" />',
        f'<meta {a} property="og:description" content="{e(og["description"])}" />',
        f'<meta {a} property="og:type" content="{e(og["type"])}" />',
        f'<meta {a} property="og:url" content="{e(og["url"])}" />',
        f'<meta {a} property="og:site_name" content="{e(og["site_name"])}" />',
    ]
    if og["image"]:
        tags.append(f'<meta {a} property="og:image" content="{e(og["image"])}" />')
        if og.get("image_alt"):
            tags.append(f'<meta {a} property="og:image:alt" content="{e(og["image_alt"])}" />')
    tags += [
        f'<meta {a} name="twitter:card" content="{e(tw["card"])}" />',
        f'<meta {a} name="twitter:title" content="{e(tw["title"])}" />',
        f'<meta {a} name="twitter:description" content="{e(tw["description"])}" />',
    ]
    if tw["image"]:
        tags.append(f'<meta {a} name="twitter:image" content="{e(tw["image"])}" />')
    if tw.get("site"):
        tags.append(f'<meta {a} name="twitter:site" content="{e(tw["site"])}" />')
    verification = meta.get("verification") or {}
    if verification.get("google"):
        tags.append(f'<meta name="google-site-verification" content="{e(verification["google"])}" />')
    if verification.get("bing"):
        tags.append(f'<meta name="msvalidate.01" content="{e(verification["bing"])}" />')
    for block in meta.get("json_ld", []):
        tags.append(f'<script {a} type="application/ld+json">{engine.json_ld_script(block)}</script>')
    ga = meta.get("google_analytics_id") or ""
    if ga and GA_ID.match(ga) and not meta["noindex"]:
        # Only a validated measurement ID is interpolated; no free-form script is accepted.
        tags.append(f'<script async src="https://www.googletagmanager.com/gtag/js?id={ga}"></script>')
        tags.append(
            "<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}"
            f"gtag('js',new Date());gtag('config','{ga}');</script>"
        )
    return tags


def _render(path: str, status_override: int | None = None, preview: bool = False) -> tuple[str, int]:
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        raise Http404("Frontend build not found. Run `npm run build` in website/.")
    template = _index_template(index.stat().st_mtime)
    meta = resolve_public(path, preview=preview)
    if status_override == 410:
        meta["title"] = f"Page removed | {meta['site_name']}"
        meta["noindex"] = True
        meta["robots"] = "noindex, nofollow"
        meta["json_ld"] = []
    block = "\n    ".join(head_tags(meta))
    return re.sub(r"<!--seo:start-->.*?<!--seo:end-->", lambda _m: block, template, flags=re.S), meta["status"]


def render_index(path: str, status_override: int | None = None, preview: bool = False) -> str:
    return _render(path, status_override, preview)[0]


@require_GET
def spa_index(request, path: str = ""):
    full = "/" + path
    # Draft previews are only resolved for signed-in CMS users.
    preview = request.GET.get("preview") in {"1", "true"} and is_cms_user(request.user)
    # Unknown addresses and unpublished records render the app's "not found"
    # screen with a real 404 status, so they are never indexed as soft 404s.
    body, status_code = _render(full, preview=preview)
    response = HttpResponse(body, status=status_code, content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "no-cache"
    return response
