"""Sort existing media-library images into categories from where they are used.

Only images still in the default "other" category are touched, and each gets the
category of its first known use; nothing is deleted or duplicated. Unused images
stay in "other".
"""

from django.db import migrations

PAGE_CATEGORY = {
    "home": "home", "about": "company", "what-we-build": "services", "products": "products",
    "projects": "projects", "careers": "careers", "contact": "contact",
}


def categorise(apps, schema_editor):
    MediaAsset = apps.get_model("media_library", "MediaAsset")
    found: dict[int, str] = {}

    def mark(mid, category):
        if mid and mid not in found:
            found[mid] = category

    site = apps.get_model("cms", "SiteSettings").objects.first()
    if site:
        for f in ("header_logo_id", "footer_logo_id", "brand_mark_id"):
            mark(getattr(site, f), "brand")
        mark(site.fallback_image_id, "defaults")
        mark(site.default_og_image_id, "defaults")
    for p in apps.get_model("products", "Product").objects.all():
        mark(p.logo_id, "products")
        mark(p.cover_id, "products")
    for s in apps.get_model("products", "ProductScreenshot").objects.all():
        mark(s.media_id, "products")
    for p in apps.get_model("projects", "Project").objects.all():
        mark(p.cover_id, "projects")
    for g in apps.get_model("projects", "ProjectImage").objects.all():
        mark(g.media_id, "projects")
    for s in apps.get_model("services", "Service").objects.all():
        mark(s.image_id, "services")
    for t in apps.get_model("team", "TeamMember").objects.all():
        mark(t.photo_id, "company")
    for s in apps.get_model("cms", "PageSection").objects.select_related("page"):
        cat = PAGE_CATEGORY.get(s.page.key, "other")
        mark(s.image_id, cat)
        mark(s.mobile_image_id, cat)
    for sm in apps.get_model("cms", "SectionMedia").objects.select_related("section__page"):
        mark(sm.media_id, PAGE_CATEGORY.get(sm.section.page.key, "other"))

    for mid, category in found.items():
        if category != "other":
            MediaAsset.objects.filter(pk=mid, category="other").update(category=category)


class Migration(migrations.Migration):
    dependencies = [
        ("cms", "0008_image_slot"),
        ("media_library", "0003_media_category"),
        ("products", "0002_product_stats"),
        ("projects", "0002_project_accent_color_project_impact_and_more"),
        ("services", "0002_service_badge_service_challenge_service_cta_label_and_more"),
        ("team", "0001_initial"),
    ]

    operations = [migrations.RunPython(categorise, migrations.RunPython.noop)]
