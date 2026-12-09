"""Create the CMS record for the 404 page with the wording the site already shows.

Only creates what is missing: an existing "not-found" page or section is never
changed, so re-running (or an administrator's edits) are always preserved.
"""

from django.db import migrations
from django.utils import timezone

LINKS = [
    {"title": "Services", "url": "/what-we-build"},
    {"title": "Products", "url": "/products"},
    {"title": "Our Work", "url": "/projects"},
    {"title": "Company", "url": "/about"},
    {"title": "Careers", "url": "/careers"},
]


def create_page(apps, schema_editor):
    PageContent = apps.get_model("cms", "PageContent")
    PageSection = apps.get_model("cms", "PageSection")
    page, _ = PageContent.objects.get_or_create(
        key="not-found",
        defaults={
            "title": "Page not found",
            "status": "published",
            "published_at": timezone.now(),
            "display_order": 99,
            "hero_eyebrow": "Error 404",
            "hero_title": "This page doesn’t exist.",
            "hero_subtitle": "The link may be outdated, or the content may have been moved or unpublished. Try one of these instead:",
            "hero_cta_label": "Back to home",
            "hero_cta_url": "/",
            "hero_secondary_label": "Start a Project",
            "hero_secondary_url": "/contact",
            "seo_title": "Page not found",
        },
    )
    PageSection.objects.get_or_create(
        page=page,
        key="links",
        defaults={"title": "Main pages", "items": LINKS, "display_order": 1, "is_visible": True},
    )


class Migration(migrations.Migration):
    dependencies = [("cms", "0005_full_cms_brand_images_interface_text")]

    operations = [migrations.RunPython(create_page, migrations.RunPython.noop)]
