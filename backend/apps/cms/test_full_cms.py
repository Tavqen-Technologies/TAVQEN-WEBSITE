"""Full CMS coverage: interface text, brand images, media usage and safe deletion,
section management, safe links and the CMS-managed 404 page.

Run with:  python manage.py test apps.cms.test_full_cms
"""

from __future__ import annotations

import io
import shutil
import tempfile

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.cms.models import InterfaceText, PageContent, PageSection, SectionMedia, SiteSettings
from apps.core.models import PublicationStatus as S
from apps.core.tests import png_bytes
from apps.media_library.models import MediaAsset

PASSWORD = "Str0ng-Passw0rd!x"
TMP_MEDIA = tempfile.mkdtemp(prefix="tavqen-fullcms-media-")


@override_settings(MEDIA_ROOT=TMP_MEDIA)
class FullCmsBase(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()
        call_command("seed_site", stdout=io.StringIO())
        self.admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN)
        self.editor = User.objects.create_user("editor@example.com", PASSWORD, role=Role.EDITOR)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)
        self.editor_api = APIClient()
        self.editor_api.force_authenticate(self.editor)

    def upload(self, name: str = "a.png") -> MediaAsset:
        res = self.api.post(
            "/api/v1/admin/media/",
            {"file": SimpleUploadedFile(name, png_bytes(), content_type="image/png"), "alt_text": name},
            format="multipart",
        )
        self.assertEqual(res.status_code, 201, res.content)
        return MediaAsset.objects.get(pk=res.json()["id"])


class InterfaceTextTests(FullCmsBase):
    URL = "/api/v1/admin/interface-text/"

    def test_saved_text_is_public_and_blank_restores_default(self):
        res = self.api.put(self.URL, {"values": {"product.view": "Open product", "faq.reset": "Clear"}}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        public = APIClient().get("/api/v1/site-settings/").json()["ui_text"]
        self.assertEqual(public["product.view"], "Open product")
        self.api.put(self.URL, {"values": {"product.view": "  "}}, format="json")
        self.assertFalse(InterfaceText.objects.filter(key="product.view").exists())
        self.assertNotIn("product.view", APIClient().get("/api/v1/site-settings/").json()["ui_text"])
        self.assertEqual(self.api.get(self.URL).json()["values"], {"faq.reset": "Clear"})

    def test_invalid_keys_are_rejected(self):
        res = self.api.put(self.URL, {"values": {"Bad Key!": "x"}}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_editor_can_read_but_not_change_live_text(self):
        self.assertEqual(self.editor_api.get(self.URL).status_code, 200)
        res = self.editor_api.put(self.URL, {"values": {"product.view": "x"}}, format="json")
        self.assertEqual(res.status_code, 403)
        self.assertIn(APIClient().get(self.URL).status_code, (401, 403))


class BrandImageTests(FullCmsBase):
    def test_logos_and_fallback_image_are_editable_and_public(self):
        logo, fallback = self.upload("logo.png"), self.upload("fallback.png")
        res = self.api.patch("/api/v1/admin/settings/", {"header_logo": logo.pk, "fallback_image": fallback.pk}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        data = APIClient().get("/api/v1/site-settings/").json()
        self.assertEqual(data["header_logo"]["id"], logo.pk)
        self.assertEqual(data["fallback_image"]["id"], fallback.pk)
        self.assertIsNone(data["footer_logo"])


class MediaUsageTests(FullCmsBase):
    def test_used_image_cannot_be_deleted_and_usage_is_listed(self):
        media = self.upload()
        section = PageSection.objects.get(page__key="home", key="hero_showcase")
        SectionMedia.objects.create(section=section, media=media)
        site = SiteSettings.load()
        site.brand_mark = media
        site.save()

        usage = self.api.get(f"/api/v1/admin/media/{media.pk}/usage/").json()["usage"]
        fields = {u["field"] for u in usage}
        self.assertEqual(fields, {"Section gallery", "Brand mark"})

        listed = next(m for m in self.api.get("/api/v1/admin/media/").json()["results"] if m["id"] == media.pk)
        self.assertEqual(listed["usage_count"], 2)

        res = self.api.delete(f"/api/v1/admin/media/{media.pk}/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(len(res.json()["usage"]), 2)
        self.assertTrue(MediaAsset.objects.filter(pk=media.pk).exists())
        self.assertTrue(SectionMedia.objects.filter(media=media).exists())

    def test_unused_image_can_be_deleted_and_unused_filter(self):
        used, unused = self.upload("used.png"), self.upload("unused.png")
        PageSection.objects.filter(page__key="home", key="hero_showcase").update(mobile_image=used)
        ids = [m["id"] for m in self.api.get("/api/v1/admin/media/", {"unused": "1"}).json()["results"]]
        self.assertIn(unused.pk, ids)
        self.assertNotIn(used.pk, ids)
        self.assertEqual(self.api.delete(f"/api/v1/admin/media/{unused.pk}/").status_code, 204)
        self.assertEqual(self.api.delete(f"/api/v1/admin/media/{used.pk}/").status_code, 409)

    def test_generic_pass_catches_unlisted_references(self):
        from apps.media_library import usage as usage_mod

        media = self.upload()
        PageContent.objects.filter(key="home").update(og_image=media)
        # Even without the curated pass the reference is found.
        found = {}

        def add(mid, *args, ref=None):
            found.setdefault(mid, []).append(ref)

        usage_mod._generic_pass(add)
        self.assertIn(media.pk, found)


class SectionManagementTests(FullCmsBase):
    def setUp(self):
        super().setUp()
        self.page = PageContent.objects.get(key="about")

    def test_reorder_sections(self):
        ids = list(self.page.sections.order_by("display_order", "id").values_list("pk", flat=True))
        new = list(reversed(ids))
        res = self.api.post("/api/v1/admin/page-sections/reorder/", {"page": self.page.pk, "ids": new}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual([s["id"] for s in res.json()], new)
        bad = self.api.post("/api/v1/admin/page-sections/reorder/", {"page": self.page.pk, "ids": new[:-1]}, format="json")
        self.assertEqual(bad.status_code, 400)

    def test_editor_cannot_change_sections_of_live_page(self):
        self.assertEqual(self.page.status, S.PUBLISHED)
        section = self.page.sections.first()
        ids = list(self.page.sections.values_list("pk", flat=True))
        self.assertEqual(self.editor_api.post("/api/v1/admin/page-sections/reorder/", {"page": self.page.pk, "ids": ids}, format="json").status_code, 403)
        self.assertEqual(self.editor_api.delete(f"/api/v1/admin/page-sections/{section.pk}/").status_code, 403)

    def test_add_section_hidden_section_and_mobile_image(self):
        media = self.upload()
        res = self.api.post("/api/v1/admin/page-sections/", {
            "page": self.page.pk, "key": "banner", "title": "A new banner", "mobile_image": media.pk, "is_visible": True,
        }, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        dup = self.api.post("/api/v1/admin/page-sections/", {"page": self.page.pk, "key": "banner"}, format="json")
        self.assertEqual(dup.status_code, 400)
        public = APIClient().get("/api/v1/pages/about/").json()["sections"]
        self.assertEqual(public["banner"]["mobile_image"]["id"], media.pk)
        self.api.patch(f"/api/v1/admin/page-sections/{res.json()['id']}/", {"is_visible": False}, format="json")
        self.assertNotIn("banner", APIClient().get("/api/v1/pages/about/").json()["sections"])

    def test_unsafe_links_are_rejected(self):
        section = self.page.sections.first()
        for value in ("javascript:alert(1)", "//evil.example", "data:text/html,x"):
            res = self.api.patch(f"/api/v1/admin/page-sections/{section.pk}/", {"cta_url": value}, format="json")
            self.assertEqual(res.status_code, 400, value)
        res = self.api.patch(f"/api/v1/admin/page-sections/{section.pk}/", {"items": [{"title": "x", "url": "javascript:x"}]}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.api.patch(f"/api/v1/admin/pages/{self.page.pk}/", {"hero_cta_url": "javascript:x"}, format="json")
        self.assertEqual(res.status_code, 400)
        ok = self.api.patch(f"/api/v1/admin/page-sections/{section.pk}/", {"cta_url": "#openings", "secondary_url": "tel:+910000"}, format="json")
        self.assertEqual(ok.status_code, 200, ok.content)


class NotFoundPageTests(FullCmsBase):
    def test_404_content_is_cms_managed_and_unpublishable(self):
        page = PageContent.objects.get(key="not-found")
        data = APIClient().get("/api/v1/pages/not-found/").json()
        self.assertEqual(data["hero_title"], page.hero_title)
        self.assertTrue(data["sections"]["links"]["items"])
        page.status = S.DRAFT
        page.save()
        self.assertEqual(APIClient().get("/api/v1/pages/not-found/").status_code, 404)

    def test_404_page_is_not_in_the_sitemap(self):
        from apps.seo import engine

        self.assertFalse(any(e.slug == "not-found" for e in engine.build_inventory()))


class SectionLayoutTests(FullCmsBase):
    def test_added_section_layout_is_public_and_validated(self):
        page = PageContent.objects.get(key="careers")
        res = self.api.post("/api/v1/admin/page-sections/", {
            "page": page.pk, "key": "partners", "layout": "cards", "display_order": 50,
            "items": [{"title": "One", "description": "x"}],
        }, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        public = APIClient().get("/api/v1/pages/careers/").json()["sections"]["partners"]
        self.assertEqual(public["layout"], "cards")
        bad = self.api.patch(f"/api/v1/admin/page-sections/{res.json()['id']}/", {"layout": "carousel3d"}, format="json")
        self.assertEqual(bad.status_code, 400)
        # Existing design sections keep the built-in layout.
        self.assertFalse(PageSection.objects.exclude(key="partners").exclude(layout="").exists())


class ImageSlotTests(FullCmsBase):
    URL = "/api/v1/admin/image-slots/"

    def test_slot_replacement_is_public_and_restorable(self):
        desk, phone = self.upload("hero.png"), self.upload("hero-phone.png")
        res = self.api.put(self.URL, {"key": "services.hero.background", "image": desk.pk, "mobile_image": phone.pk}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        slots = APIClient().get("/api/v1/site-settings/").json()["image_slots"]
        self.assertEqual(slots["services.hero.background"]["image"]["id"], desk.pk)
        self.assertEqual(slots["services.hero.background"]["mobile_image"]["id"], phone.pk)
        # Saving again updates the same row (no duplicates).
        self.api.put(self.URL, {"key": "services.hero.background", "image": phone.pk, "mobile_image": None}, format="json")
        from apps.cms.models import ImageSlot

        self.assertEqual(ImageSlot.objects.filter(key="services.hero.background").count(), 1)
        # Restore default: both empty removes the replacement.
        self.api.put(self.URL, {"key": "services.hero.background", "image": None, "mobile_image": None}, format="json")
        self.assertFalse(ImageSlot.objects.exists())
        self.assertEqual(APIClient().get("/api/v1/site-settings/").json()["image_slots"], {})

    def test_slot_images_are_protected_from_deletion(self):
        media = self.upload()
        self.api.put(self.URL, {"key": "contact.hero.illustration", "image": media.pk}, format="json")
        usage = self.api.get(f"/api/v1/admin/media/{media.pk}/usage/").json()["usage"]
        self.assertEqual([u["field"] for u in usage], ["Website image"])
        self.assertIn("contact.hero.illustration", usage[0]["admin_url"])
        self.assertEqual(self.api.delete(f"/api/v1/admin/media/{media.pk}/").status_code, 409)

    def test_permissions_and_validation(self):
        media = self.upload()
        self.assertEqual(self.editor_api.get(self.URL).status_code, 200)
        self.assertEqual(self.editor_api.put(self.URL, {"key": "home.hero.background", "image": media.pk}, format="json").status_code, 403)
        self.assertIn(APIClient().put(self.URL, {"key": "home.hero.background"}, format="json").status_code, (401, 403))
        self.assertEqual(self.api.put(self.URL, {"key": "Bad Key", "image": media.pk}, format="json").status_code, 400)
        self.assertEqual(self.api.put(self.URL, {"key": "home.hero.background", "image": 999999}, format="json").status_code, 400)


class MediaCategoryTests(FullCmsBase):
    def test_upload_category_filter_and_edit(self):
        res = self.api.post(
            "/api/v1/admin/media/",
            {"file": SimpleUploadedFile("logo.png", png_bytes(), content_type="image/png"), "category": "brand"},
            format="multipart",
        )
        self.assertEqual(res.status_code, 201, res.content)
        logo_id = res.json()["id"]
        other = self.upload("misc.png")
        self.assertEqual(other.category, "other")
        ids = [m["id"] for m in self.api.get("/api/v1/admin/media/", {"category": "brand"}).json()["results"]]
        self.assertEqual(ids, [logo_id])
        self.assertEqual(self.api.patch(f"/api/v1/admin/media/{other.pk}/", {"category": "backgrounds"}, format="json").json()["category"], "backgrounds")
        self.assertEqual(self.api.patch(f"/api/v1/admin/media/{other.pk}/", {"category": "nonsense"}, format="json").status_code, 400)


class ImageSlotFitTests(FullCmsBase):
    URL = "/api/v1/admin/image-slots/"

    def test_fit_and_position_are_public_validated_and_restorable(self):
        from apps.cms.models import ImageSlot

        media = self.upload()
        res = self.api.put(self.URL, {"key": "projects.default.cover", "image": media.pk, "fit": "contain", "position": "30% 70%"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        slot = APIClient().get("/api/v1/site-settings/").json()["image_slots"]["projects.default.cover"]
        self.assertEqual((slot["fit"], slot["position"]), ("contain", "30% 70%"))
        for bad in ({"fit": "stretch"}, {"position": "150% 10%"}, {"position": "middle"}):
            self.assertEqual(self.api.put(self.URL, {"key": "projects.default.cover", "image": media.pk, **bad}, format="json").status_code, 400, bad)
        # Brand pictures live in site settings; their slot row keeps only the fitting.
        self.api.put(self.URL, {"key": "brand.header_logo", "image": None, "fit": "contain", "position": "left"}, format="json")
        self.assertEqual(APIClient().get("/api/v1/site-settings/").json()["image_slots"]["brand.header_logo"]["position"], "left")
        # Restore default clears the picture and the fitting together.
        self.api.put(self.URL, {"key": "projects.default.cover", "image": None, "mobile_image": None, "fit": "", "position": ""}, format="json")
        self.assertFalse(ImageSlot.objects.filter(key="projects.default.cover").exists())
