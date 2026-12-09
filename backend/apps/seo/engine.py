"""
The single source of truth for what the public site tells search engines.

* ``build_inventory``   every public URL the site can serve, from real records
* ``effective_meta``    the metadata a page renders, with the source of each value
* ``structured_data``   JSON-LD generated from CMS data (+ validated custom blocks)
* ``sitemap_entries``   which URLs go in sitemap.xml and why others are excluded
* ``link_graph``        internal links found in structured CMS fields

The server-rendered HTML (config/seo_views.py), the public resolve endpoint
used by the React app, the audit and the CMS previews all call these
functions, so the CMS never shows something the site does not do.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any
from urllib.parse import urlsplit

from apps.careers.models import JobOpening
from apps.cms.models import LegalPage, NavigationItem, PageContent, SEOSettings, SiteSettings
from apps.core.models import PublicationStatus
from apps.media_library.models import MediaAsset
from apps.products.models import Product
from apps.projects.models import Project
from apps.services.models import Service

from .models import RedirectRule, SEOGlobalSettings

ROUTE_PAGE_KEYS = {
    "/": "home",
    "/what-we-build": "what-we-build",
    "/products": "products",
    "/projects": "projects",
    "/about": "about",
    "/careers": "careers",
    "/contact": "contact",
}
PAGE_KEY_ROUTES = {v: k for k, v in ROUTE_PAGE_KEYS.items()}
DETAIL_PREFIXES = {"products": "product", "projects": "project", "careers": "job", "legal": "legal", "what-we-build": "service"}
# Service detail pages live under the existing services page, so its URL is preserved.
SERVICE_PREFIX = "/what-we-build/"
KIND_LABELS = {
    "page": "Page", "service": "Service", "product": "Product", "project": "Project", "job": "Job opening", "legal": "Legal page",
    "custom": "Custom path",
}
# Paths that are never public content and are always noindex.
PRIVATE_PREFIXES = ("/admin", "/api", "/django-admin", "/static", "/media", "/client/", "/proposal/")
FALLBACK_OG_IMAGE = "/brand/tavqen-og.png"
FALLBACK_LOGO = "/brand/tavqen-icon-512.png"


@dataclass
class Entry:
    path: str
    kind: str
    label: str
    status: str
    obj: Any = None
    admin_url: str = ""
    updated_at: datetime | None = None
    default_title: str = ""
    default_title_source: str = ""
    default_description: str = ""
    default_description_source: str = ""
    default_image: MediaAsset | None = None
    h1: str = ""
    slug: str = ""
    images: list[MediaAsset] = field(default_factory=list)

    @property
    def public(self) -> bool:
        return self.status == PublicationStatus.PUBLISHED

    @property
    def kind_label(self) -> str:
        return KIND_LABELS.get(self.kind, self.kind)


def normalize_path(value: str) -> str:
    return SEOSettings.normalize_path(value)


# ---------------------------------------------------------------------------
# Inventory
# ---------------------------------------------------------------------------


def _first(*values: str) -> tuple[str, str]:
    """First non-empty (value, source) pair."""
    for value, source in values:
        if value and str(value).strip():
            return str(value).strip(), source
    return "", ""


def _page_entry(page: PageContent) -> Entry:
    path = PAGE_KEY_ROUTES[page.key]
    title, tsrc = _first((page.seo_title, "Page SEO title field"), (page.title if page.key != "home" else "", "Page title"))
    desc, dsrc = _first((page.seo_description, "Page SEO description field"), (page.hero_subtitle, "Hero subtitle"))
    images = [s.image for s in page.sections.all() if s.is_visible and s.image_id]
    images += [m.media for s in page.sections.all() if s.is_visible for m in s.media_items.all()]
    h1 = " ".join(x for x in (page.hero_title, page.hero_highlight) if x).strip()
    return Entry(
        path=path, kind="page", label=page.title, status=page.status, obj=page, admin_url=f"/admin/pages/{page.pk}",
        updated_at=page.updated_at, default_title=title, default_title_source=tsrc, default_description=desc,
        default_description_source=dsrc, default_image=page.og_image, h1=h1, slug=page.key, images=images,
    )


def _service_entry(s: Service) -> Entry:
    title, tsrc = _first((s.seo_title, "Service SEO title field"), (s.title, "Service title"))
    desc, dsrc = _first(
        (s.seo_description, "Service SEO description field"), (s.summary, "Service summary"), (s.tagline, "Service tagline"),
    )
    return Entry(
        path=f"{SERVICE_PREFIX}{s.slug}", kind="service", label=s.title, status=s.status, obj=s, admin_url=f"/admin/services/{s.pk}",
        updated_at=s.updated_at, default_title=title, default_title_source=tsrc, default_description=desc,
        default_description_source=dsrc, default_image=s.image, h1=s.title, slug=s.slug, images=[s.image] if s.image_id else [],
    )


def _product_entry(p: Product) -> Entry:
    title, tsrc = _first((p.seo_title, "Product SEO title field"), (p.name, "Product name"))
    desc, dsrc = _first((p.seo_description, "Product SEO description field"), (p.summary, "Product summary"), (p.tagline, "Product tagline"))
    images = [m for m in (p.logo, p.cover) if m] + [s.media for s in p.screenshots.all()]
    return Entry(
        path=f"/products/{p.slug}", kind="product", label=p.name, status=p.status, obj=p, admin_url=f"/admin/products/{p.pk}",
        updated_at=p.updated_at, default_title=title, default_title_source=tsrc, default_description=desc,
        default_description_source=dsrc, default_image=p.cover or p.logo, h1=p.name, slug=p.slug, images=images,
    )


def _project_entry(p: Project) -> Entry:
    title, tsrc = _first((p.seo_title, "Project SEO title field"), (p.title, "Project title"))
    desc, dsrc = _first((p.seo_description, "Project SEO description field"), (p.summary, "Project summary"))
    images = ([p.cover] if p.cover else []) + [g.media for g in p.gallery.all()]
    return Entry(
        path=f"/projects/{p.slug}", kind="project", label=p.title, status=p.status, obj=p, admin_url=f"/admin/projects/{p.pk}",
        updated_at=p.updated_at, default_title=title, default_title_source=tsrc, default_description=desc,
        default_description_source=dsrc, default_image=p.cover, h1=p.title, slug=p.slug, images=images,
    )


def _job_entry(j: JobOpening) -> Entry:
    title, tsrc = _first((j.seo_title, "Job SEO title field"), (j.title, "Job title"))
    desc, dsrc = _first((j.seo_description, "Job SEO description field"), (j.summary, "Job summary"))
    return Entry(
        path=f"/careers/{j.slug}", kind="job", label=j.title, status=j.status, obj=j, admin_url=f"/admin/careers/{j.pk}",
        updated_at=j.updated_at, default_title=title, default_title_source=tsrc, default_description=desc,
        default_description_source=dsrc, h1=j.title, slug=j.slug,
    )


def _legal_entry(lp: LegalPage) -> Entry:
    title, tsrc = _first((lp.seo_title, "Legal SEO title field"), (lp.title, "Legal page title"))
    desc, dsrc = _first((lp.seo_description, "Legal SEO description field"))
    return Entry(
        path=f"/legal/{lp.slug}", kind="legal", label=lp.title, status=lp.status, obj=lp, admin_url=f"/admin/legal/{lp.pk}",
        updated_at=lp.updated_at, default_title=title, default_title_source=tsrc, default_description=desc,
        default_description_source=dsrc, h1=lp.title, slug=lp.slug,
    )


def _pages_qs():
    return PageContent.objects.select_related("og_image").prefetch_related("sections__image", "sections__media_items__media")


def _products_qs():
    return Product.objects.select_related("logo", "cover", "category").prefetch_related("screenshots__media")


def _projects_qs():
    return Project.objects.select_related("cover").prefetch_related("gallery__media")


def build_inventory(include_custom: bool = True) -> list[Entry]:
    entries = [_page_entry(p) for p in _pages_qs() if p.key in PAGE_KEY_ROUTES]
    entries.sort(key=lambda e: list(ROUTE_PAGE_KEYS).index(e.path))
    entries += [_service_entry(s) for s in Service.objects.select_related("image")]
    entries += [_product_entry(p) for p in _products_qs()]
    entries += [_project_entry(p) for p in _projects_qs()]
    entries += [_job_entry(j) for j in JobOpening.objects.all()]
    entries += [_legal_entry(lp) for lp in LegalPage.objects.all()]
    if include_custom:
        known = {e.path for e in entries}
        for rec in SEOSettings.objects.exclude(path__in=known).only("path", "updated_at"):
            entries.append(Entry(path=rec.path, kind="custom", label=rec.path, status="unknown", updated_at=rec.updated_at))
    return entries


def entry_for_path(path: str) -> Entry | None:
    """Resolve one path without building the full inventory."""
    path = normalize_path(path)
    key = ROUTE_PAGE_KEYS.get(path)
    if key:
        page = _pages_qs().filter(key=key).first()
        return _page_entry(page) if page else None
    m = re.match(r"^/(products|projects|careers|legal|what-we-build)/([\w-]+)$", path)
    if not m:
        return None
    section, slug = m.groups()
    if section == "what-we-build":
        obj = Service.objects.select_related("image").filter(slug=slug).first()
        return _service_entry(obj) if obj else None
    if section == "products":
        obj = _products_qs().filter(slug=slug).first()
        return _product_entry(obj) if obj else None
    if section == "projects":
        obj = _projects_qs().filter(slug=slug).first()
        return _project_entry(obj) if obj else None
    if section == "careers":
        obj = JobOpening.objects.filter(slug=slug).first()
        return _job_entry(obj) if obj else None
    obj = LegalPage.objects.filter(slug=slug).first()
    return _legal_entry(obj) if obj else None


# ---------------------------------------------------------------------------
# Effective metadata
# ---------------------------------------------------------------------------


def media_url(m: MediaAsset | None) -> str:
    return m.file.url if m is not None and m.file else ""


def absolute(base: str, url: str) -> str:
    if not url:
        return ""
    return url if url.startswith(("http://", "https://")) else f"{base}{url}"


def apply_title_template(title: str, site_name: str, template: str) -> str:
    if not title:
        return ""
    if site_name and site_name.lower() in title.lower():
        return title
    try:
        return (template or "{title} | {site_name}").format(title=title, site_name=site_name)
    except (KeyError, IndexError, ValueError):
        return f"{title} | {site_name}"


def robots_content(directives: dict) -> str:
    parts = ["noindex" if directives["noindex"] else "index", "nofollow" if directives["nofollow"] else "follow"]
    if directives["noindex"]:
        return ", ".join(parts)  # preview limits are meaningless for pages kept out of results
    if directives.get("max_snippet") is not None:
        parts.append(f"max-snippet:{int(directives['max_snippet'])}")
    if directives.get("max_image_preview"):
        parts.append(f"max-image-preview:{directives['max_image_preview']}")
    if directives.get("max_video_preview") is not None:
        parts.append(f"max-video-preview:{int(directives['max_video_preview'])}")
    return ", ".join(parts)


class Context:
    """Lazily loaded singletons shared by one request / audit run."""

    def __init__(self):
        self.site = SiteSettings.load()
        self.g = SEOGlobalSettings.load()
        self.base = self.g.base_url
        self._media: dict[int, MediaAsset | None] = {}

    def media(self, media_id) -> MediaAsset | None:
        if not media_id:
            return None
        if media_id not in self._media:
            self._media[media_id] = MediaAsset.objects.filter(pk=media_id).first()
        return self._media[media_id]


def effective_meta(entry: Entry | None, values: dict | None, ctx: Context, path: str | None = None) -> dict:
    """
    Metadata for a page. ``values`` is a Page SEO snapshot (``live`` for the
    public site, the working copy for CMS previews) or None.
    """
    site, g, base = ctx.site, ctx.g, ctx.base
    v = values or {}
    path = entry.path if entry else normalize_path(path or "/")
    site_name = site.site_name or "Tavqen Technology"
    sources: dict[str, str] = {}

    private = path.startswith(PRIVATE_PREFIXES)
    if entry is None:
        private_title = "Client Portal" if path.startswith("/client/") else "Proposal" if path.startswith("/proposal/") else "CMS"
        raw_title, sources["title"] = (private_title, "Private area") if private else ("Page not found", "Not a public page")
        description, sources["description"] = site.default_seo_description or site.description or site.tagline, "Site default description"
    else:
        raw_title, sources["title"] = _first(
            (v.get("title"), "Page SEO"), (entry.default_title, entry.default_title_source)
        )
        description, sources["description"] = _first(
            (v.get("description"), "Page SEO"),
            (entry.default_description, entry.default_description_source),
            (site.default_seo_description, "Site default description"),
            (site.description, "Site description"),
            (site.tagline, "Site tagline"),
        )
    if raw_title:
        title = apply_title_template(raw_title, site_name, g.title_template)
    else:
        title, sources["title"] = _first((site.default_seo_title, "Site default title"), (site_name, "Site name"))

    canonical_override = (v.get("canonical_url") or "").strip()
    canonical = canonical_override or f"{base}{path if path != '/' else '/'}"
    sources["canonical"] = "Page SEO (custom)" if canonical_override else "Automatic (page URL)"

    # Images
    image, sources["image"] = None, ""
    for media, src in (
        (ctx.media(v.get("og_image_id")), "Page SEO social image"),
        (entry.default_image if entry else None, "Content image"),
        (site.default_og_image, "Site default social image"),
    ):
        if media is not None and media.file:
            image, sources["image"] = media, src
            break
    image_url = absolute(base, media_url(image)) if image else absolute(base, FALLBACK_OG_IMAGE)
    if not image:
        sources["image"] = "Built-in brand image"
    image_alt = (image.alt_text if image else "") or ""

    is_public = bool(entry and entry.public)
    noindex_reason = ""
    if private:
        noindex_reason = "Private CMS or system path"
    elif entry is None:
        noindex_reason = "Not a public page"
    elif not is_public:
        noindex_reason = f"{entry.status.title()} content is not public"
    elif v.get("noindex"):
        noindex_reason = "Marked noindex in Page SEO"
    elif g.discourage_indexing:
        noindex_reason = "Site-wide indexing is disabled in SEO settings"
    directives = {
        "noindex": bool(noindex_reason),
        "nofollow": bool(v.get("nofollow")) or private or entry is None,
        "max_snippet": v.get("max_snippet") if v.get("max_snippet") is not None else g.default_max_snippet,
        "max_image_preview": v.get("max_image_preview") or g.default_max_image_preview or "",
        "max_video_preview": v.get("max_video_preview") if v.get("max_video_preview") is not None else g.default_max_video_preview,
    }

    og_title = (v.get("og_title") or "").strip() or title
    og_description = (v.get("og_description") or "").strip() or description
    default_type = "article" if entry and entry.kind in {"product", "project", "job"} else "website"
    og_type = v.get("og_type") or default_type
    tw_image_media = ctx.media(v.get("twitter_image_id"))
    twitter_image = absolute(base, media_url(tw_image_media)) if tw_image_media else image_url
    twitter_card = v.get("twitter_card") or ("summary_large_image" if twitter_image else "summary")

    return {
        "path": path,
        "title": title,
        "raw_title": raw_title,
        "description": description,
        "canonical": canonical,
        "canonical_is_self": canonical.rstrip("/") == f"{base}{path}".rstrip("/"),
        "robots": robots_content(directives),
        "directives": directives,
        "noindex_reason": noindex_reason,
        "og": {
            "title": og_title, "description": og_description, "type": og_type, "url": canonical,
            "image": image_url, "image_alt": image_alt, "site_name": site_name,
        },
        "twitter": {
            "card": twitter_card,
            "title": (v.get("twitter_title") or "").strip() or og_title,
            "description": (v.get("twitter_description") or "").strip() or og_description,
            "image": twitter_image,
            "site": g.twitter_site,
        },
        "site_name": site_name,
        "sources": sources,
    }


# ---------------------------------------------------------------------------
# Structured data
# ---------------------------------------------------------------------------

EMPLOYMENT_TYPES = {"full_time": "FULL_TIME", "part_time": "PART_TIME", "contract": "CONTRACTOR", "internship": "INTERN"}
PAGE_TYPES = {"about": "AboutPage", "contact": "ContactPage", "products": "CollectionPage", "projects": "CollectionPage", "careers": "CollectionPage"}


def organization_schema(ctx: Context) -> dict:
    site, g, base = ctx.site, ctx.g, ctx.base
    org: dict[str, Any] = {
        "@type": "Organization",
        "@id": f"{base}/#organization",
        "name": g.organization_name or site.site_name,
        "url": f"{base}/",
        "logo": absolute(base, media_url(g.organization_logo)) or absolute(base, FALLBACK_LOGO),
    }
    if g.organization_legal_name:
        org["legalName"] = g.organization_legal_name
    if g.organization_description or site.description:
        org["description"] = g.organization_description or site.description
    same_as = [str(link.get("url")) for link in (site.social_links or []) if str(link.get("url", "")).startswith("https://")]
    if same_as:
        org["sameAs"] = same_as
    if g.include_contact_point and site.contact_email:
        org["contactPoint"] = [{"@type": "ContactPoint", "contactType": "customer support", "email": site.contact_email}]
    return org


def _breadcrumbs(entry: Entry, ctx: Context) -> dict:
    base = ctx.base
    parents = {
        "product": ("Products", "/products"), "project": ("Projects", "/projects"), "job": ("Careers", "/careers"),
        "service": ("Services", "/what-we-build"),
    }
    items = [("Home", f"{base}/")]
    if entry.kind in parents:
        name, p = parents[entry.kind]
        items.append((name, f"{base}{p}"))
    items.append((entry.label, f"{base}{entry.path}"))
    return {
        "@type": "BreadcrumbList",
        "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(items)],
    }


def auto_schema(entry: Entry, meta: dict, ctx: Context) -> list[dict]:
    """Schema generated only from real CMS fields. Nothing is invented: no
    ratings, reviews, prices, availability or addresses."""
    base = ctx.base
    blocks: list[dict] = []
    if entry.kind == "page" and entry.path == "/":
        blocks.append(organization_schema(ctx))
        blocks.append({
            "@type": "WebSite", "@id": f"{base}/#website", "name": ctx.site.site_name, "url": f"{base}/",
            "publisher": {"@id": f"{base}/#organization"},
        })
        return blocks
    page_type = PAGE_TYPES.get(getattr(entry.obj, "key", ""), "WebPage")
    webpage = {
        "@type": page_type, "name": meta["raw_title"] or entry.label, "url": meta["canonical"],
        "isPartOf": {"@type": "WebSite", "url": f"{base}/", "name": ctx.site.site_name},
    }
    if meta["description"]:
        webpage["description"] = meta["description"]
    if entry.kind in {"page", "project", "legal", "service"}:
        blocks.append(webpage)
    if entry.kind != "page":
        blocks.append(_breadcrumbs(entry, ctx))
    obj = entry.obj
    if entry.kind == "product":
        app: dict[str, Any] = {
            "@type": "SoftwareApplication", "name": obj.name, "url": meta["canonical"],
            "publisher": {"@type": "Organization", "name": ctx.g.organization_name or ctx.site.site_name, "url": f"{base}/"},
        }
        if obj.summary or obj.tagline:
            app["description"] = obj.summary or obj.tagline
        if obj.platforms:
            app["operatingSystem"] = ", ".join(obj.platforms)
        if obj.category_id:
            app["applicationCategory"] = obj.category.name
        if obj.current_version:
            app["softwareVersion"] = obj.current_version
        img = obj.cover or obj.logo
        if img:
            app["image"] = absolute(base, media_url(img))
        blocks.insert(0, app)
    elif entry.kind == "service":
        svc: dict[str, Any] = {
            "@type": "Service", "name": obj.title, "url": meta["canonical"],
            "provider": {"@type": "Organization", "name": ctx.g.organization_name or ctx.site.site_name, "url": f"{base}/"},
        }
        if obj.summary or obj.tagline:
            svc["description"] = obj.summary or obj.tagline
        if obj.badge:
            svc["serviceType"] = obj.badge
        if obj.image_id:
            svc["image"] = absolute(base, media_url(obj.image))
        blocks.insert(0, svc)
    elif entry.kind == "job":
        job: dict[str, Any] = {
            "@type": "JobPosting", "title": obj.title,
            "description": obj.description or obj.summary or obj.title,
            "employmentType": EMPLOYMENT_TYPES.get(obj.employment_type, obj.employment_type.upper()),
            "hiringOrganization": {
                "@type": "Organization", "name": ctx.g.organization_name or ctx.site.site_name, "sameAs": f"{base}/",
                "logo": absolute(base, media_url(ctx.g.organization_logo)) or absolute(base, FALLBACK_LOGO),
            },
        }
        if obj.published_at:
            job["datePosted"] = obj.published_at.date().isoformat()
        if obj.closes_on:
            job["validThrough"] = obj.closes_on.isoformat()
        if obj.workplace == "remote":
            job["jobLocationType"] = "TELECOMMUTE"
        elif obj.location:
            job["jobLocation"] = {"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": obj.location}}
        if obj.department:
            job["occupationalCategory"] = obj.department
        blocks.insert(0, job)
    return blocks


def _types(block: dict) -> set[str]:
    t = block.get("@type")
    return set(t) if isinstance(t, list) else {t} if isinstance(t, str) else set()


def custom_blocks(raw) -> list[dict]:
    if raw is None or raw == "" or raw == []:
        return []
    items = raw if isinstance(raw, list) else [raw]
    return [dict(i) for i in items if isinstance(i, dict)]


def structured_data(entry: Entry | None, meta: dict, values: dict | None, ctx: Context) -> dict:
    """Final JSON-LD blocks plus warnings. A custom block replaces generated
    blocks of the same @type, so the page never carries duplicates."""
    if entry is None or not entry.public and not (values or {}).get("_preview"):
        return {"blocks": [], "warnings": [], "conflicts": []}
    auto = auto_schema(entry, meta, ctx)
    custom = custom_blocks((values or {}).get("custom_json_ld"))
    custom_types = set().union(*[_types(b) for b in custom]) if custom else set()
    conflicts = sorted(t for b in auto for t in _types(b) if t in custom_types)
    kept = [b for b in auto if not (_types(b) & custom_types)]
    blocks = [{"@context": "https://schema.org", **b, "_source": "generated"} for b in kept]
    blocks += [{**({"@context": "https://schema.org"} if "@context" not in b else {}), **b, "_source": "custom"} for b in custom]
    warnings = validate_schema_blocks(blocks, entry)
    return {"blocks": blocks, "warnings": warnings, "conflicts": conflicts}


def validate_schema_blocks(blocks: list[dict], entry: Entry | None = None) -> list[str]:
    warnings: list[str] = []
    for b in blocks:
        types = _types(b)
        if not types:
            warnings.append("A structured data block has no @type.")
        if "JobPosting" in types:
            if not b.get("datePosted"):
                warnings.append("JobPosting has no datePosted (set when the job is published).")
            if b.get("jobLocationType") == "TELECOMMUTE" and not b.get("applicantLocationRequirements"):
                warnings.append(
                    "Remote JobPosting has no applicantLocationRequirements; Google may not show it as a job result. "
                    "Add it as custom JSON-LD if the job is limited to specific countries."
                )
            if not b.get("jobLocation") and b.get("jobLocationType") != "TELECOMMUTE":
                warnings.append("JobPosting has no location. Add a location to the job opening.")
            valid = b.get("validThrough")
            if valid and str(valid) < date.today().isoformat():
                warnings.append("JobPosting validThrough is in the past - unpublish the job or update its closing date.")
        if "SoftwareApplication" in types and not (b.get("offers") or b.get("aggregateRating")):
            warnings.append(
                "SoftwareApplication has no offers or ratings, so it is not eligible for software rich results. "
                "This is expected: prices and ratings are never invented."
            )
        if _contains_key(b, {"aggregateRating", "review"}) and b.get("_source") == "custom":
            warnings.append("Custom schema contains ratings or reviews. Only publish genuine reviews that are visible on the page.")
    return warnings


def _contains_key(obj, keys: set[str]) -> bool:
    if isinstance(obj, dict):
        return any(k in keys or _contains_key(v, keys) for k, v in obj.items())
    if isinstance(obj, list):
        return any(_contains_key(i, keys) for i in obj)
    return False


def json_ld_script(block: dict) -> str:
    """Serialize one block for a <script> tag, escaping anything that could
    close the tag or start markup."""
    clean = {k: v for k, v in block.items() if k != "_source"}
    text = json.dumps(clean, ensure_ascii=False, separators=(",", ":"))
    return text.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


# ---------------------------------------------------------------------------
# Redirects and sitemap
# ---------------------------------------------------------------------------


def active_redirect_sources() -> dict[str, RedirectRule]:
    return {r.source_path: r for r in RedirectRule.objects.filter(is_active=True)}


def live_values(path: str) -> dict:
    rec = SEOSettings.objects.filter(path=normalize_path(path)).only("live").first()
    return dict(rec.live) if rec and rec.live else {}


def sitemap_entries(inventory: list[Entry] | None = None, ctx: Context | None = None) -> tuple[list[dict], list[dict]]:
    ctx = ctx or Context()
    g = ctx.g
    inventory = inventory if inventory is not None else build_inventory()
    lives = {r.path: (r.live or {}) for r in SEOSettings.objects.only("path", "live")}
    redirects = active_redirect_sources()
    type_enabled = {
        "page": True, "service": True, "product": g.sitemap_include_products, "project": g.sitemap_include_projects,
        "job": g.sitemap_include_jobs, "legal": g.sitemap_include_legal, "custom": False,
    }
    included, excluded = [], []
    for e in inventory:
        reason = ""
        live = lives.get(e.path, {})
        if e.kind == "custom":
            reason = "Custom path - not a page the site generates"
        elif not e.public:
            reason = f"{e.status.title()} - not public"
        elif not type_enabled.get(e.kind, True):
            reason = f"{e.kind_label} pages are excluded in sitemap settings"
        elif e.path in redirects:
            reason = f"Redirected to {redirects[e.path].destination or 'a 410 response'}"
        elif live.get("noindex"):
            reason = "Marked noindex"
        elif g.discourage_indexing:
            reason = "Site-wide indexing is disabled"
        else:
            canonical = (live.get("canonical_url") or "").strip()
            if canonical and canonical.rstrip("/") != f"{ctx.base}{e.path}".rstrip("/"):
                reason = f"Canonical points to {canonical}"
        row = {"path": e.path, "label": e.label, "kind": e.kind, "admin_url": e.admin_url}
        if reason:
            excluded.append({**row, "reason": reason})
        else:
            included.append({
                **row, "loc": f"{ctx.base}{e.path if e.path != '/' else '/'}",
                "lastmod": e.updated_at.date().isoformat() if e.updated_at else None,
            })
    return included, excluded


# ---------------------------------------------------------------------------
# Internal links
# ---------------------------------------------------------------------------

MD_LINK = re.compile(r"\]\((/[^)\s]*)\)")


def _internal_target(url: str, base: str) -> str | None:
    url = (url or "").strip()
    if not url or url.startswith(("#", "mailto:", "tel:")):
        return None
    if url.startswith(("http://", "https://")):
        parts, own = urlsplit(url), urlsplit(base)
        if parts.netloc.lower() != own.netloc.lower():
            return None
        url = parts.path or "/"
    if not url.startswith("/"):
        return None
    return normalize_path(url)


def link_graph(inventory: list[Entry], ctx: Context | None = None) -> dict:
    """Links found in structured CMS fields (navigation, CTAs, listings,
    related records). Free-text bodies are plain text on this site, so they
    contain no links to inspect."""
    ctx = ctx or Context()
    base = ctx.base
    by_path = {e.path: e for e in inventory}
    public = {e.path for e in inventory if e.public}
    redirects = active_redirect_sources()
    links: list[dict] = []

    def add(src: str, src_label: str, url: str, where: str, edit_url: str):
        target = _internal_target(url, base)
        if target is None or target.startswith(PRIVATE_PREFIXES):
            return
        links.append({"from": src, "from_label": src_label, "to": target, "where": where, "edit_url": edit_url, "url": url})

    for item in NavigationItem.objects.filter(is_active=True):
        add("*", f"Site {item.get_location_display().lower()}", item.url, f"Navigation: {item.label}", "/admin/navigation")
    for page in PageContent.objects.filter(status=PublicationStatus.PUBLISHED).prefetch_related("sections__product_links__product"):
        src = PAGE_KEY_ROUTES.get(page.key)
        if not src:
            continue
        add(src, page.title, page.hero_cta_url, "Hero button", f"/admin/pages/{page.pk}")
        add(src, page.title, page.hero_secondary_url, "Hero secondary button", f"/admin/pages/{page.pk}")
        for s in page.sections.all():
            if not s.is_visible:
                continue
            add(src, page.title, s.cta_url, f"Section {s.key} button", f"/admin/pages/{page.pk}")
            for link in s.product_links.all():
                if link.product.status == PublicationStatus.PUBLISHED:
                    add(src, page.title, f"/products/{link.product.slug}", f"Section {s.key}", f"/admin/pages/{page.pk}")
    listing = {"product": "/products", "project": "/projects", "job": "/careers", "service": "/what-we-build"}
    for e in inventory:
        if e.public and e.kind in listing and listing[e.kind] in public:
            add(listing[e.kind], by_path[listing[e.kind]].label, e.path, "Listing", by_path[listing[e.kind]].admin_url)
    for svc in Service.objects.published().prefetch_related("related_services"):
        for rs in svc.related_services.all():
            if rs.status == PublicationStatus.PUBLISHED:
                add(f"{SERVICE_PREFIX}{svc.slug}", svc.title, f"{SERVICE_PREFIX}{rs.slug}", "Related services", f"/admin/services/{svc.pk}")
    if "/" in public:
        for svc in Service.objects.published()[:12]:
            add("/", "Home", f"{SERVICE_PREFIX}{svc.slug}", "Services", f"/admin/services/{svc.pk}")
    for p in Product.objects.published().prefetch_related("related_products"):
        for rp in p.related_products.all():
            if rp.status == PublicationStatus.PUBLISHED:
                add(f"/products/{p.slug}", p.name, f"/products/{rp.slug}", "Related products", f"/admin/products/{p.pk}")
    if "/" in public:
        for pr in Project.objects.published().filter(is_featured=True)[:4]:
            add("/", "Home", f"/projects/{pr.slug}", "Featured projects", f"/admin/projects/{pr.pk}")
    if "/what-we-build" in public:
        for svc in Service.objects.published().prefetch_related("related_projects"):
            for pr in svc.related_projects.all():
                if pr.status == PublicationStatus.PUBLISHED:
                    add("/what-we-build", "Services", f"/projects/{pr.slug}", f"Service: {svc.title}", f"/admin/services/{svc.pk}")
    for lp in LegalPage.objects.published():
        for url in MD_LINK.findall(lp.body or ""):
            add(f"/legal/{lp.slug}", lp.title, url, "Legal text", f"/admin/legal/{lp.pk}")

    inbound: dict[str, list[dict]] = {}
    outbound: dict[str, list[dict]] = {}
    broken, to_redirect = [], []
    for link in links:
        target = link["to"]
        if target in redirects:
            to_redirect.append({**link, "redirect_to": redirects[target].destination})
        elif target not in public:
            reason = "draft or archived content" if target in by_path else "no page at this address"
            broken.append({**link, "reason": reason})
            continue
        inbound.setdefault(target, []).append(link)
        outbound.setdefault(link["from"], []).append(link)
    return {"inbound": inbound, "outbound": outbound, "broken": broken, "to_redirect": to_redirect}


def related_suggestions(entry: Entry, inventory: list[Entry]) -> list[dict]:
    """Real relationships an editor may want to link (never auto-inserted)."""
    out: list[dict] = []
    obj = entry.obj
    public = {e.path: e for e in inventory if e.public}

    def push(path: str, why: str):
        if path != entry.path and path in public and all(o["path"] != path for o in out):
            out.append({"path": path, "label": public[path].label, "kind": public[path].kind, "why": why})

    if entry.kind == "product" and obj is not None:
        for rp in obj.related_products.all():
            push(f"/products/{rp.slug}", "Marked as a related product")
        if obj.category_id:
            for p in Product.objects.published().filter(category_id=obj.category_id).exclude(pk=obj.pk)[:5]:
                push(f"/products/{p.slug}", f"Same category ({obj.category.name})")
    elif entry.kind == "project" and obj is not None:
        if obj.category_id:
            for p in Project.objects.published().filter(category_id=obj.category_id).exclude(pk=obj.pk)[:5]:
                push(f"/projects/{p.slug}", "Same project category")
        for svc in obj.services.all():
            push("/what-we-build", f"Delivered under the service “{svc.title}”")
    elif entry.kind == "service" and obj is not None:
        for rs in obj.related_services.all():
            push(f"{SERVICE_PREFIX}{rs.slug}", "Marked as a related service")
        for pr in obj.related_projects.all():
            push(f"/projects/{pr.slug}", "Related project")
    elif entry.kind == "job":
        push("/careers", "Careers overview")
        push("/about", "Company background for applicants")
    if entry.kind in {"product", "project", "service"}:
        push("/contact", "Next step for interested visitors")
    return out
