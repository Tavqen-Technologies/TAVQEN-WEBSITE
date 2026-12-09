"""
Import the genuine Tavqen product media from the redesign reference repository.

* TAVQEN PDF and TAVQEN VPlayer app screenshots -> product screenshot galleries.
* Tavqen promo graphics (product1-4.jpg) -> Home -> "hero_showcase" section gallery.
* Product copy from the design's product detail pages fills product fields that are
  EMPTY in the CMS. Nothing that already has a value is changed, nothing is deleted,
  and the product lifecycle/status is never touched.

Deliberately NOT imported (Phase 1 critical findings): client project images
(public/projects/*.webp and their product1-4.webp copies), the placeholder phone
screens (mobile.avif, website.avif), testimonials and unverified figures such as
"22+ Tools" or "Available" status claims.

Idempotent: files are recognised by their original filename and imported once.

    python manage.py import_design_assets --dry-run
    python manage.py import_design_assets --source "D:\\tavqen_web_design\\TAVQEN-Web\\src\\assits"
"""

from __future__ import annotations

from pathlib import Path

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.cms.models import PageSection, SectionMedia
from apps.media_library.models import MediaAsset
from apps.media_library.processing import validate_and_optimize
from apps.products.models import Product, ProductScreenshot

DEFAULT_SOURCE = r"D:\tavqen_web_design\TAVQEN-Web\src\assits"
PREFIX = "design-"  # original_filename prefix that marks imported files

SCREENSHOTS = {
    "tavqen-pdf": [
        ("products/pdf-hero.jpg", "Showcase", "Tavqen PDF promotional showcase with app screens"),
        ("products/pdf-overview.jpg", "Overview", "Overview of Tavqen PDF screens and tools"),
        ("products/pdf-home-dark.jpg", "Home (dark)", "Tavqen PDF home screen in dark theme with quick tools"),
        ("products/pdf-home-light.jpg", "Home (light)", "Tavqen PDF home screen in light theme"),
        ("products/pdf-all-tools.jpg", "All tools", "Tavqen PDF list of PDF tools"),
        ("products/pdf-conversion.jpg", "Images to PDF", "Tavqen PDF images to PDF conversion screen"),
        ("products/pdf-files.jpg", "My files", "Tavqen PDF file manager screen"),
        ("products/pdf-settings.jpg", "Settings", "Tavqen PDF settings screen"),
    ],
    "tavqen-vplayer": [
        ("products/vplayer-hero.jpg", "Showcase", "Tavqen VPlayer promotional showcase with app screens"),
        ("products/vplayer-overview.jpg", "Overview", "Overview of Tavqen VPlayer screens"),
        ("products/vplayer-home-dark.jpg", "Home (dark)", "Tavqen VPlayer home screen with Continue Watching"),
        ("products/vplayer-home-light.jpg", "Home (light)", "Tavqen VPlayer home screen in light mode"),
        ("products/vplayer-library.jpg", "Library", "Tavqen VPlayer library screen"),
        ("products/vplayer-search.jpg", "Search", "Tavqen VPlayer private local search screen"),
        ("products/vplayer-collections.jpg", "Add titles", "Tavqen VPlayer titles manager screen"),
    ],
}

SHOWCASE = [
    ("products/product1.jpg", "Tavqen PDF and VPlayer promotional graphic"),
    ("products/product2.jpg", "Tavqen PDF promotional graphic"),
    ("products/product3.jpg", "Tavqen website shown on a desktop monitor"),
    ("products/product4.jpg", "Tavqen website hero preview"),
]

# Filled only where the CMS field is empty. Facts from the products' own detail pages.
PRODUCT_COPY = {
    "tavqen-pdf": {
        "tagline": "Complete mobile PDF solution",
        "summary": "Organise, convert, compress and manage PDF files from one clean Android app.",
        "description": (
            "Tavqen PDF helps mobile users organise, convert, compress and manage PDF files - combining Merge PDF, "
            "Split PDF, Images to PDF, PDF to Images, Compress PDF and fast tool search inside one clean app."
        ),
        "platforms": ["Android"],
        "stats": [{"value": "Android", "label": "Platform"}, {"value": "On-device", "label": "Image conversion"}],
        "features": [
            {"title": "Merge PDF", "description": "Combine multiple PDF files into one structured document before sharing or archiving.",
             "benefit": "Bring related notes, invoices or application pages together in one file."},
            {"title": "Split PDF", "description": "Extract specific page ranges or split multi-page files into smaller documents.",
             "benefit": "Share only the pages that are needed."},
            {"title": "Images to PDF & PDF to Images", "description": "Turn camera photos into PDF files or export PDF pages as images.",
             "benefit": "Prepare receipts, forms and study notes in the format you need."},
            {"title": "Compress PDF & tool search", "description": "Reduce file size and find tools quickly from the home search bar.",
             "benefit": "Upload forms within file-size limits without leaving the app."},
        ],
    },
    "tavqen-vplayer": {
        "tagline": "Private on-device video player",
        "summary": "A video player for the videos you own, with Continue Watching and private on-device search.",
        "description": (
            "Tavqen VPlayer focuses on the videos you own - offering Continue Watching auto-resume, customisable playback "
            "speed and seek intervals, dark and system appearance themes, and private search that stays on your device."
        ),
        "platforms": ["Android"],
        "stats": [{"value": "Android", "label": "Platform"}, {"value": "On-device", "label": "Library search"}],
        "features": [
            {"title": "Continue Watching & auto-resume", "description": "Pick up unfinished videos directly from the home screen.",
             "benefit": "Return to saved clips and lectures without scrubbing for your spot."},
            {"title": "Playback speed & seek interval", "description": "Set the default playback speed and jump interval in Settings.",
             "benefit": "Choose a pace and skip precision that suits what you are watching."},
            {"title": "Private folder & title search", "description": "Search local videos by title, file name or folder with no cloud uploads.",
             "benefit": "Find files quickly while personal videos stay on your device."},
            {"title": "Appearance themes", "description": "Switch between dark and system-matching themes.",
             "benefit": "Comfortable viewing in bright and low-light environments."},
        ],
    },
}


class Command(BaseCommand):
    help = "Import genuine product screenshots and promo graphics from the redesign repository (never overwrites)."

    def add_arguments(self, parser):
        parser.add_argument("--source", default=DEFAULT_SOURCE, help="Path to the design repository's src/assits folder.")
        parser.add_argument("--dry-run", action="store_true", help="Report what would happen without writing.")

    def handle(self, *args, source: str, dry_run: bool, **options):
        root = Path(source)
        if not root.is_dir():
            raise CommandError(f"Source folder not found: {root}")
        self.dry = dry_run
        self.root = root
        self.report: list[str] = []
        with transaction.atomic():
            self._products()
            self._showcase()
            if dry_run:
                transaction.set_rollback(True)
        prefix = "[dry run] " if dry_run else ""
        for line in self.report or ["Nothing to import - everything is already present."]:
            self.stdout.write(prefix + line)

    # ------------------------------------------------------------------
    def _media(self, rel: str, alt: str) -> MediaAsset | None:
        name = PREFIX + Path(rel).name
        existing = MediaAsset.objects.filter(original_filename=name).first()
        if existing:
            return existing
        path = self.root / rel
        if not path.is_file():
            self.report.append(f"missing source file, skipped: {rel}")
            return None
        upload = SimpleUploadedFile(name, path.read_bytes(), content_type="image/jpeg")
        try:
            processed, mime = validate_and_optimize(upload)
        except ValidationError as exc:
            self.report.append(f"rejected {rel}: {'; '.join(exc.messages)}")
            return None
        asset = MediaAsset(title=Path(rel).stem, alt_text=alt, original_filename=name, mime_type=mime, size_bytes=processed.size)
        asset.file.save(processed.name, processed, save=False)
        asset.save()
        self.report.append(f"imported media: {rel}")
        return asset

    def _products(self):
        for slug, shots in SCREENSHOTS.items():
            product = Product.objects.filter(slug=slug).first()
            if product is None:
                self.report.append(f"product '{slug}' not found, skipped")
                continue
            order = (product.screenshots.order_by("-display_order").values_list("display_order", flat=True).first() or 0) + 1
            for rel, caption, alt in shots:
                media = self._media(rel, alt)
                if media is None or product.screenshots.filter(media=media).exists():
                    continue
                ProductScreenshot.objects.create(product=product, media=media, caption=caption, display_order=order)
                order += 1
                self.report.append(f"  {product.name}: screenshot '{caption}'")
            filled = []
            for field, value in PRODUCT_COPY.get(slug, {}).items():
                if getattr(product, field) in ("", None, []):
                    setattr(product, field, value)
                    filled.append(field)
            if product.cover_id is None:
                hero = product.screenshots.filter(caption="Showcase").select_related("media").first()
                if hero:
                    product.cover = hero.media
                    filled.append("cover")
            if filled:
                product.save()
                self.report.append(f"  {product.name}: filled empty fields {', '.join(filled)}")

    def _showcase(self):
        section = PageSection.objects.filter(page__key="home", key="hero_showcase").first()
        if section is None:
            self.report.append("home/hero_showcase section not found (run seed_site first), skipped")
            return
        order = section.media_items.count()
        for rel, alt in SHOWCASE:
            media = self._media(rel, alt)
            if media is None or section.media_items.filter(media=media).exists():
                continue
            SectionMedia.objects.create(section=section, media=media, display_order=order)
            order += 1
            self.report.append(f"  home showcase: {rel}")
