"""Where is each media-library image used?

One source of truth for the media library (usage panel and the delete guard) and
the SEO image report. Two passes:

1. A curated pass gives readable labels, the public path and the admin link
   for every content type that shows images.
2. A generic pass walks every database relation that points at ``MediaAsset``
   so that a reference the curated pass does not know about (a future model, a
   new field) still blocks deletion instead of silently breaking content.
"""

from __future__ import annotations

from collections import defaultdict

from apps.core.models import PublicationStatus

from .models import MediaAsset

Usage = dict[int, list[dict]]


# The names visitors see in the site menu (stored page titles may differ, e.g. "About").
PAGE_NAMES = {
    "home": "Home", "about": "Company", "what-we-build": "Services", "products": "Products", "projects": "Our Work",
    "careers": "Careers", "contact": "Start a Project", "not-found": "Page not found",
}


def page_name(page) -> str:
    return PAGE_NAMES.get(page.key, page.title)


def _nice(key: str) -> str:
    return key.replace("_", " ").replace("-", " ").capitalize()


def _route(key: str) -> str:
    from apps.seo.engine import PAGE_KEY_ROUTES

    return PAGE_KEY_ROUTES.get(key, "")


def media_usage() -> Usage:
    from apps.cms.models import ImageSlot, PageContent, PageSection, SectionMedia, SEOSettings, SiteSettings
    from apps.products.models import Product, ProductScreenshot
    from apps.projects.models import Project, ProjectImage
    from apps.seo.models import SEOGlobalSettings
    from apps.services.models import Service
    from apps.team.models import TeamMember

    usage: Usage = defaultdict(list)
    seen: set[tuple] = set()  # (media id, model label, object pk, field) already reported

    def add(mid, label, path, admin_url, field, public, ref=None):
        if not mid:
            return
        if ref is not None:
            key = (mid, *ref)
            if key in seen:
                return
            seen.add(key)
        usage[mid].append({"label": label, "path": path, "admin_url": admin_url, "field": field, "public": bool(public)})

    published = PublicationStatus.PUBLISHED
    for p in Product.objects.all():
        pub = p.status == published
        add(p.logo_id, p.name, f"/products/{p.slug}", f"/admin/products/{p.pk}", "Logo", pub, ("products.product", p.pk, "logo"))
        add(p.cover_id, p.name, f"/products/{p.slug}", f"/admin/products/{p.pk}", "Cover", pub, ("products.product", p.pk, "cover"))
    for s in ProductScreenshot.objects.select_related("product"):
        add(s.media_id, s.product.name, f"/products/{s.product.slug}", f"/admin/products/{s.product_id}", "Screenshot",
            s.product.status == published, ("products.productscreenshot", s.pk, "media"))
    for p in Project.objects.all():
        add(p.cover_id, p.title, f"/projects/{p.slug}", f"/admin/projects/{p.pk}", "Cover", p.status == published,
            ("projects.project", p.pk, "cover"))
    for g in ProjectImage.objects.select_related("project"):
        add(g.media_id, g.project.title, f"/projects/{g.project.slug}", f"/admin/projects/{g.project_id}", "Gallery",
            g.project.status == published, ("projects.projectimage", g.pk, "media"))
    for pg in PageContent.objects.all():
        add(pg.og_image_id, page_name(pg), _route(pg.key), f"/admin/pages/{pg.pk}", "Social image", pg.status == published,
            ("cms.pagecontent", pg.pk, "og_image"))
    for s in PageSection.objects.select_related("page"):
        live = s.page.status == published and s.is_visible
        label = f"{page_name(s.page)} · {_nice(s.key)}"
        add(s.image_id, label, _route(s.page.key), f"/admin/pages/{s.page_id}", "Section image", live, ("cms.pagesection", s.pk, "image"))
        add(s.mobile_image_id, label, _route(s.page.key), f"/admin/pages/{s.page_id}", "Section mobile image", live,
            ("cms.pagesection", s.pk, "mobile_image"))
    for sm in SectionMedia.objects.select_related("section__page"):
        pg = sm.section.page
        add(sm.media_id, f"{page_name(pg)} · {_nice(sm.section.key)}", _route(pg.key), f"/admin/pages/{pg.pk}", "Section gallery",
            pg.status == published and sm.section.is_visible, ("cms.sectionmedia", sm.pk, "media"))
    for t in TeamMember.objects.all():
        add(t.photo_id, t.name, "/about", f"/admin/team/{t.pk}", "Team photo", t.status == published, ("team.teammember", t.pk, "photo"))
    for svc in Service.objects.all():
        add(svc.image_id, svc.title, f"/what-we-build/{svc.slug}", f"/admin/services/{svc.pk}", "Service image",
            svc.status == published, ("services.service", svc.pk, "image"))

    for slot in ImageSlot.objects.all():
        for attr, label in (("image", "Website image"), ("mobile_image", "Website image (mobile)")):
            add(getattr(slot, f"{attr}_id"), f"Website images · {slot.key}", "*", f"/admin/images?slot={slot.key}", label, True,
                ("cms.imageslot", slot.pk, attr))

    site = SiteSettings.load()
    for field, label in (
        ("default_og_image", "Default social image"), ("header_logo", "Header logo"), ("footer_logo", "Footer logo"),
        ("brand_mark", "Brand mark"), ("fallback_image", "Fallback image"),
    ):
        admin_url = "/admin/seo/settings" if field == "default_og_image" else "/admin/settings"
        add(getattr(site, f"{field}_id"), "Site settings", "*", admin_url, label, True, ("cms.sitesettings", site.pk, field))
    g = SEOGlobalSettings.load()
    add(g.organization_logo_id, "Organization", "/", "/admin/seo/settings", "Organization logo", True,
        ("seo.seoglobalsettings", g.pk, "organization_logo"))
    for r in SEOSettings.objects.all():
        edit = f"/admin/seo/pages/edit?path={r.path}"
        add(r.og_image_id, r.path, r.path, edit, "SEO social image", bool(r.live), ("cms.seosettings", r.pk, "og_image"))
        add(r.twitter_image_id, r.path, r.path, edit, "SEO X image", bool(r.live), ("cms.seosettings", r.pk, "twitter_image"))
        # The published snapshot can still point at an image the working copy no longer uses.
        live = r.live or {}
        for key, label in (("og_image_id", "Published SEO social image"), ("twitter_image_id", "Published SEO X image")):
            mid = live.get(key)
            if isinstance(mid, int) and mid not in (r.og_image_id, r.twitter_image_id):
                add(mid, r.path, r.path, edit, label, True, ("cms.seosettings.live", r.pk, key))

    _generic_pass(add)
    return usage


def _generic_pass(add) -> None:
    """Report any remaining database reference to a media asset."""
    for rel in MediaAsset._meta.get_fields(include_hidden=True):
        if not (rel.is_relation and rel.auto_created and not rel.concrete):
            continue
        model = rel.related_model
        field = rel.field
        label_model = model._meta.label_lower
        if rel.many_to_many:
            through = field.remote_field.through
            src = field.m2m_field_name()
            tgt = field.m2m_reverse_field_name()
            for obj_id, mid in through.objects.values_list(f"{src}_id", f"{tgt}_id"):
                add(mid, f"{model._meta.verbose_name.capitalize()} #{obj_id}", "", "", field.verbose_name.capitalize(), False,
                    (label_model, obj_id, field.name))
            continue
        attname = field.attname
        for obj_id, mid in model._default_manager.filter(**{f"{attname}__isnull": False}).values_list("pk", attname):
            add(mid, f"{model._meta.verbose_name.capitalize()} #{obj_id}", "", "", field.verbose_name.capitalize(), False,
                (label_model, obj_id, field.name))


def usage_for(asset_id: int) -> list[dict]:
    return media_usage().get(asset_id, [])

