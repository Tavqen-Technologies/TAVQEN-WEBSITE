"""Server-rendered SEO surfaces: robots.txt, sitemap.xml and index.html
with per-route <title>/<meta> tags so crawlers and social previews see real
metadata without executing JavaScript."""

from __future__ import annotations

import html
import re
from functools import lru_cache

from django.conf import settings
from django.http import Http404, HttpResponse
from django.views.decorators.cache import cache_control
from django.views.decorators.http import require_GET

from apps.careers.models import JobOpening
from apps.cms.models import LegalPage, PageContent, SEOSettings, SiteSettings
from apps.core.models import PublicationStatus
from apps.products.models import Product
from apps.projects.models import Project

ROUTE_PAGE_KEYS = {
    "/": "home",
    "/what-we-build": "what-we-build",
    "/products": "products",
    "/projects": "projects",
    "/about": "about",
    "/careers": "careers",
    "/contact": "contact",
}


@require_GET
@cache_control(max_age=3600, public=True)
def robots_txt(request):
    lines = [
        "User-agent: *",
        "Disallow: /admin/",
        "Disallow: /api/",
        "Disallow: /django-admin/",
        f"Sitemap: {settings.SITE_URL}/sitemap.xml",
    ]
    return HttpResponse("\n".join(lines) + "\n", content_type="text/plain")


@require_GET
@cache_control(max_age=3600, public=True)
def sitemap_xml(request):
    noindex = set(SEOSettings.objects.filter(noindex=True).values_list("path", flat=True))
    entries: list[tuple[str, object]] = []
    pages = {p.key: p for p in PageContent.objects.filter(status=PublicationStatus.PUBLISHED)}
    for route, key in ROUTE_PAGE_KEYS.items():
        if key in pages:
            entries.append((route, pages[key].updated_at))
    for prefix, model in (("/products/", Product), ("/projects/", Project), ("/careers/", JobOpening), ("/legal/", LegalPage)):
        for slug, updated in model.objects.published().values_list("slug", "updated_at"):
            entries.append((f"{prefix}{slug}", updated))
    body = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for route, updated in entries:
        if route in noindex:
            continue
        body.append(
            f"  <url><loc>{html.escape(settings.SITE_URL + route)}</loc>"
            f"<lastmod>{updated.date().isoformat()}</lastmod></url>"
        )
    body.append("</urlset>")
    return HttpResponse("\n".join(body), content_type="application/xml")


def resolve_meta(path: str) -> dict:
    site = SiteSettings.load()
    path = "/" + path.strip("/")
    path = path.rstrip("/") or "/"
    meta = {
        "title": site.default_seo_title or site.site_name,
        "description": site.default_seo_description or site.description or site.tagline,
        "image": site.default_og_image.file.url if site.default_og_image_id else "",
        "noindex": path.startswith("/admin"),
        "type": "website",
    }

    def apply(title="", description="", image=None):
        if title:
            meta["title"] = f"{title} | {site.site_name}" if site.site_name not in title else title
        if description:
            meta["description"] = description
        if image:
            meta["image"] = image.file.url

    key = ROUTE_PAGE_KEYS.get(path)
    if key:
        page = PageContent.objects.filter(key=key, status=PublicationStatus.PUBLISHED).select_related("og_image").first()
        if page:
            title = page.seo_title or (page.title if key != "home" else "")
            apply(title, page.seo_description or page.hero_subtitle, page.og_image)
    else:
        m = re.match(r"^/(products|projects|careers|legal)/([\w-]+)$", path)
        if m:
            section, slug = m.groups()
            model = {"products": Product, "projects": Project, "careers": JobOpening, "legal": LegalPage}[section]
            obj = model.objects.published().filter(slug=slug).first()
            if obj is not None:
                name = getattr(obj, "name", None) or obj.title
                desc = getattr(obj, "seo_description", "") or getattr(obj, "summary", "") or getattr(obj, "tagline", "")
                cover = getattr(obj, "cover", None)
                apply(getattr(obj, "seo_title", "") or name, desc, cover)
                meta["type"] = "article"

    override = SEOSettings.objects.filter(path=path).select_related("og_image").first()
    if override:
        apply(override.title, override.description, override.og_image)
        meta["noindex"] = meta["noindex"] or override.noindex
        if override.canonical_url:
            meta["canonical"] = override.canonical_url
    meta.setdefault("canonical", settings.SITE_URL + (path if path != "/" else "/"))
    if meta["image"] and meta["image"].startswith("/"):
        meta["image"] = settings.SITE_URL + meta["image"]
    meta["site_name"] = site.site_name
    meta["verification"] = site.google_site_verification
    return meta


@lru_cache(maxsize=1)
def _index_template(mtime: float) -> str:
    return (settings.FRONTEND_DIST / "index.html").read_text(encoding="utf-8")


def render_index(path: str) -> str:
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        raise Http404("Frontend build not found. Run `npm run build` in website/.")
    template = _index_template(index.stat().st_mtime)
    meta = resolve_meta(path)
    e = lambda v: html.escape(str(v or ""), quote=True)  # noqa: E731
    tags = [
        f"<title>{e(meta['title'])}</title>",
        f'<meta name="description" content="{e(meta["description"])}" />',
        f'<link rel="canonical" href="{e(meta["canonical"])}" />',
        f'<meta property="og:title" content="{e(meta["title"])}" />',
        f'<meta property="og:description" content="{e(meta["description"])}" />',
        f'<meta property="og:type" content="{e(meta["type"])}" />',
        f'<meta property="og:url" content="{e(meta["canonical"])}" />',
        f'<meta property="og:site_name" content="{e(meta["site_name"])}" />',
        '<meta name="twitter:card" content="summary_large_image" />',
    ]
    if meta["image"]:
        tags.append(f'<meta property="og:image" content="{e(meta["image"])}" />')
    if meta["noindex"]:
        tags.append('<meta name="robots" content="noindex, nofollow" />')
    if meta["verification"]:
        tags.append(f'<meta name="google-site-verification" content="{e(meta["verification"])}" />')
    block = "\n    ".join(tags)
    # Replace the default <title> and the marked default meta block.
    template = re.sub(r"<!--seo:start-->.*?<!--seo:end-->", block, template, flags=re.S)
    return template


@require_GET
def spa_index(request, path: str = ""):
    response = HttpResponse(render_index("/" + path), content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "no-cache"
    return response
