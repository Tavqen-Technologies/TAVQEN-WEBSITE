"""Phase 3 redesign: backend extensions.

Covers the additive CMS fields, service detail pages in the SEO engine, the
multi-service inquiry (incl. AI) and section media galleries.

Run with:  python manage.py test apps.core.test_redesign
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
from apps.cms.models import PageContent, PageSection, SEOSettings, SiteSettings
from apps.core.models import PublicationStatus as S
from apps.crm.models import Lead
from apps.inquiries.models import ProjectInquiry
from apps.media_library.models import MediaAsset
from apps.seo import engine
from apps.seo.models import RedirectRule, SEOGlobalSettings
from apps.seo.views import resolve_public
from apps.services.models import Service

from .tests import png_bytes

PASSWORD = "Str0ng-Passw0rd!x"
TMP_MEDIA = tempfile.mkdtemp(prefix="tavqen-redesign-media-")



class RedesignBase(TestCase):
    def setUp(self):
        cache.clear()
        call_command("seed_site", stdout=io.StringIO())
        self.admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)


class ServiceDetailSeoTests(RedesignBase):
    def setUp(self):
        super().setUp()
        self.svc = Service.objects.get(slug="web-development")
        self.svc.tagline = "Digital experiences built to perform"
        self.svc.badge = "Web Development"
        self.svc.save()

    def test_published_service_page_is_a_known_public_route(self):
        meta = resolve_public(f"/what-we-build/{self.svc.slug}")
        self.assertEqual(meta["status"], 200)
        self.assertFalse(meta["noindex"])
        self.assertTrue(meta["canonical"].endswith(f"/what-we-build/{self.svc.slug}"))
        self.assertIn(self.svc.title, meta["title"])
        types = [b["@type"] for b in meta["json_ld"]]
        self.assertIn("Service", types)
        self.assertIn("BreadcrumbList", types)
        crumbs = next(b for b in meta["json_ld"] if b["@type"] == "BreadcrumbList")["itemListElement"]
        self.assertEqual([c["name"] for c in crumbs], ["Home", "Services", self.svc.title])

    def test_draft_and_unknown_service_pages_are_404_and_noindex(self):
        self.svc.status = S.DRAFT
        self.svc.save()
        for path in (f"/what-we-build/{self.svc.slug}", "/what-we-build/no-such-service"):
            meta = resolve_public(path)
            self.assertEqual(meta["status"], 404, path)
            self.assertTrue(meta["noindex"], path)

    def test_spa_route_returns_200_for_service_and_404_for_unknown(self):
        # The SPA shell needs a built index.html; use a minimal one for the test.
        tmp = tempfile.mkdtemp(prefix="tavqen-dist-")
        try:
            with open(f"{tmp}/index.html", "w", encoding="utf-8") as fh:
                fh.write("<html><head><!--seo:start--><title>x</title><!--seo:end--></head><body></body></html>")
            with override_settings(FRONTEND_DIST=__import__("pathlib").Path(tmp)):
                ok = self.client.get(f"/what-we-build/{self.svc.slug}")
                self.assertEqual(ok.status_code, 200)
                self.assertIn(b'data-seo="server"', ok.content)
                self.assertIn(b'"@type":"Service"', ok.content)
                self.assertEqual(self.client.get("/what-we-build/no-such-service").status_code, 404)
                # Existing URLs are unchanged.
                self.assertEqual(self.client.get("/what-we-build").status_code, 200)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_sitemap_lists_published_services(self):
        body = self.client.get("/sitemap.xml").content.decode()
        self.assertIn(f"/what-we-build/{self.svc.slug}</loc>", body)
        self.svc.status = S.DRAFT
        self.svc.save()
        cache.clear()
        body = self.client.get("/sitemap.xml").content.decode()
        self.assertNotIn(f"/what-we-build/{self.svc.slug}</loc>", body)

    def test_service_slug_change_moves_its_page_seo_record(self):
        SEOSettings.objects.create(path=f"/what-we-build/{self.svc.slug}", title="Custom title")
        self.svc.slug = "websites"
        self.svc.save()
        self.assertTrue(SEOSettings.objects.filter(path="/what-we-build/websites").exists())
        self.assertFalse(SEOSettings.objects.filter(path="/what-we-build/web-development").exists())

    def test_hero_highlight_is_part_of_the_page_h1(self):
        page = PageContent.objects.get(key="home")
        page.hero_title, page.hero_highlight = "Building digital products", "delivering powerful services."
        page.save()
        entry = engine.entry_for_path("/")
        self.assertEqual(entry.h1, "Building digital products delivering powerful services.")

    def test_public_service_detail_includes_detail_fields_and_published_related_services(self):
        other = Service.objects.get(slug="game-development")
        draft = Service.objects.get(slug="uiux-design")
        draft.status = S.DRAFT
        draft.save()
        res = self.api.patch(f"/api/v1/admin/services/{self.svc.pk}/", {
            "metrics": [{"value": "100%", "label": "Responsive"}],
            "process": [{"title": "Discover", "description": "Understand goals."}],
            "features": ["Business websites"], "visual_type": "web", "related_services": [other.pk, draft.pk, self.svc.pk],
        }, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertNotIn(self.svc.pk, res.json()["related_services"])  # a service never relates to itself
        data = APIClient().get(f"/api/v1/services/{self.svc.slug}/").json()
        self.assertEqual(data["metrics"], [{"value": "100%", "label": "Responsive"}])
        self.assertEqual(data["visual_type"], "web")
        self.assertEqual([s["slug"] for s in data["related_services"]], ["game-development"])  # draft hidden

    def test_metrics_validation(self):
        res = self.api.patch(f"/api/v1/admin/services/{self.svc.pk}/", {"metrics": [{"value": "", "label": "x"}]}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("metrics", res.json()["error"]["fields"])


class DesignAliasRedirectTests(RedesignBase):
    def test_seed_redirects_design_urls_to_existing_pages(self):
        call_command("seed_site", stdout=io.StringIO())  # idempotent second run
        expected = {
            "/home": "/", "/company": "/about", "/services": "/what-we-build", "/service": "/what-we-build",
            "/product": "/products", "/our-work": "/projects", "/work": "/projects", "/career": "/careers",
            "/start-a-project": "/contact", "/project": "/contact",
        }
        rules = {r.source_path: r for r in RedirectRule.objects.all()}
        for source, dest in expected.items():
            self.assertIn(source, rules)
            self.assertEqual((rules[source].destination, rules[source].redirect_type, rules[source].is_active), (dest, 301, True))
            res = self.client.get(source + "?id=ai-solutions")
            self.assertEqual(res.status_code, 301, source)
            self.assertTrue(res["Location"].startswith(dest), res["Location"])
        self.assertEqual(RedirectRule.objects.count(), len(expected))  # no duplicates on re-run

    def test_seed_does_not_override_an_existing_rule(self):
        RedirectRule.objects.all().delete()
        RedirectRule.objects.create(source_path="/company", destination="/careers", redirect_type=302)
        call_command("seed_site", stdout=io.StringIO())
        rule = RedirectRule.objects.get(source_path="/company")
        self.assertEqual((rule.destination, rule.redirect_type), ("/careers", 302))


class InquiryServicesTests(RedesignBase):
    URL = "/api/v1/inquiries/"
    BASE = {"inquiry_type": "project", "name": "Ada Lovelace", "email": "ada@example.com",
            "description": "We need a new website and an AI assistant.", "budget_range": "₹50,000 – ₹1,00,000", "website": ""}

    def test_multiple_services_including_ai_are_stored_and_first_is_project_type(self):
        res = APIClient().post(self.URL, {**self.BASE, "services": ["web", "ai", "web"]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        inq = ProjectInquiry.objects.get()
        self.assertEqual((inq.project_type, inq.services), ("web", ["web", "ai"]))
        self.assertTrue(Lead.objects.filter(inquiry=inq).exists())  # CRM lead still created
        admin = self.api.get(f"/api/v1/admin/inquiries/{inq.pk}/").json()
        self.assertEqual(admin["services_labels"], ["Web application", "AI solutions & automation"])

    def test_ai_only_inquiry(self):
        res = APIClient().post(self.URL, {**self.BASE, "services": ["ai"]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(ProjectInquiry.objects.get().project_type, "ai")

    def test_project_inquiry_requires_a_service(self):
        res = APIClient().post(self.URL, {**self.BASE, "services": []}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("services", res.json()["error"]["fields"])

    def test_unknown_service_is_rejected(self):
        res = APIClient().post(self.URL, {**self.BASE, "services": ["crypto"]}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_legacy_single_project_type_still_accepted(self):
        res = APIClient().post(self.URL, {**self.BASE, "project_type": "mobile"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(ProjectInquiry.objects.get().services, ["mobile"])


@override_settings(MEDIA_ROOT=TMP_MEDIA)
class SectionMediaAndSettingsTests(RedesignBase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_MEDIA, ignore_errors=True)

    def upload(self, name: str) -> MediaAsset:
        res = self.api.post("/api/v1/admin/media/", {"file": SimpleUploadedFile(name, png_bytes(), content_type="image/png"), "alt_text": name}, format="multipart")
        self.assertEqual(res.status_code, 201, res.content)
        return MediaAsset.objects.get(pk=res.json()["id"])

    def test_section_gallery_is_ordered_and_public(self):
        section = PageSection.objects.get(page__key="home", key="hero_showcase")
        a, b = self.upload("a.png"), self.upload("b.png")
        res = self.api.patch(f"/api/v1/admin/page-sections/{section.pk}/", {
            "highlight": "delivering powerful services.", "media": [{"media": b.pk, "caption": "Second"}, {"media": a.pk}],
        }, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual([m["caption"] for m in res.json()["media_items"]], ["Second", ""])
        public = APIClient().get("/api/v1/pages/home/").json()["sections"]["hero_showcase"]
        self.assertEqual(public["highlight"], "delivering powerful services.")
        self.assertEqual([m["media"]["id"] for m in public["media"]], [b.pk, a.pk])

    def test_site_settings_expose_contact_channels_and_verified_legal_name_only(self):
        s = SiteSettings.load()
        s.whatsapp_number, s.office_hours, s.availability_text = "+91 90000 00000", "Mon - Fri", "Accepting new projects"
        s.save()
        data = APIClient().get("/api/v1/site-settings/").json()
        self.assertEqual((data["whatsapp_number"], data["office_hours"], data["availability_text"]), ("+91 90000 00000", "Mon - Fri", "Accepting new projects"))
        self.assertEqual(data["legal_name"], "")  # nothing published until the owner enters it
        g = SEOGlobalSettings.load()
        g.organization_legal_name = "Example Legal Name Pvt Ltd"
        g.save()
        self.assertEqual(APIClient().get("/api/v1/site-settings/").json()["legal_name"], "Example Legal Name Pvt Ltd")
        # legal_name is read-only through site settings
        self.api.patch("/api/v1/admin/settings/", {"legal_name": "Other"}, format="json")
        self.assertEqual(SEOGlobalSettings.load().organization_legal_name, "Example Legal Name Pvt Ltd")


class DesignNavigationCommandTests(TestCase):
    def setUp(self):
        from apps.cms.models import NavigationItem

        self.Nav = NavigationItem
        for i, (label, url) in enumerate([("Home", "/"), ("What We Build", "/what-we-build"), ("Projects", "/projects"), ("About", "/about"), ("Contact", "/contact")]):
            NavigationItem.objects.create(label=label, url=url, location="header", display_order=i)
        # An item an editor already renamed must be left alone.
        NavigationItem.objects.filter(url="/projects").update(label="Case studies")

    def labels(self):
        return list(self.Nav.objects.filter(location="header").order_by("display_order").values_list("label", "url"))

    def test_dry_run_changes_nothing(self):
        before = self.labels()
        call_command("apply_design_navigation", "--dry-run", stdout=io.StringIO())
        self.assertEqual(self.labels(), before)

    def test_renames_seed_items_keeps_urls_and_editor_changes(self):
        out = io.StringIO()
        call_command("apply_design_navigation", stdout=out)
        self.assertEqual(
            self.labels(),
            [("Home", "/"), ("Company", "/about"), ("Services", "/what-we-build"), ("Case studies", "/projects"), ("Start a Project", "/contact")],
        )
        self.assertIn("skip", out.getvalue())
        out2 = io.StringIO()
        call_command("apply_design_navigation", stdout=out2)  # idempotent
        self.assertIn("0 item(s) updated", out2.getvalue())


class ServiceStatusExposureTests(TestCase):
    def test_public_detail_includes_status_for_preview_banner(self):
        Service.objects.create(title="Web Development", slug="web-development", status=S.PUBLISHED)
        res = APIClient().get("/api/v1/services/web-development/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["status"], "published")
