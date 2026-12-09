"""Backend test suite: models, publishing, permissions, CRUD, submissions,
uploads, throttling, SEO surfaces and management commands."""

from __future__ import annotations

import io
import shutil
import tempfile

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.audit.models import AuditLog
from apps.careers.models import JobApplication, JobOpening
from apps.cms.models import FAQ, NavigationItem, PageContent, SiteSettings
from apps.core.models import PublicationStatus as S
from apps.inquiries.models import ProjectInquiry
from apps.media_library.models import MediaAsset
from apps.products.models import Product, ProductCategory
from apps.projects.models import CaseStudy, Project
from apps.services.models import Service

TMP_MEDIA = tempfile.mkdtemp(prefix="tavqen-test-media-")
TMP_PRIVATE = tempfile.mkdtemp(prefix="tavqen-test-private-")

PASSWORD = "Str0ng-Test-Passw0rd!"


def png_bytes(size=(64, 48), color=(115, 84, 216)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"


@override_settings(MEDIA_ROOT=TMP_MEDIA, PRIVATE_MEDIA_ROOT=TMP_PRIVATE)
class BaseAPITest(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_MEDIA, ignore_errors=True)
        shutil.rmtree(TMP_PRIVATE, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.superadmin = User.objects.create_superuser("super@example.com", PASSWORD)
        self.admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN)
        self.editor = User.objects.create_user("editor@example.com", PASSWORD, role=Role.EDITOR)

    def as_user(self, user):
        self.client.force_authenticate(user)
        return self.client


class ModelTests(BaseAPITest):
    def test_slug_generated_and_unique(self):
        a = Project.objects.create(title="Atlas Platform")
        b = Project.objects.create(title="Atlas Platform")
        self.assertEqual(a.slug, "atlas-platform")
        self.assertEqual(b.slug, "atlas-platform-2")

    def test_published_at_set_on_publish(self):
        p = Product.objects.create(name="Tool", status=S.PUBLISHED)
        self.assertIsNotNone(p.published_at)

    def test_site_settings_singleton(self):
        SiteSettings.load()
        SiteSettings(site_name="Other").save()
        self.assertEqual(SiteSettings.objects.count(), 1)

    def test_verified_downloads_only_when_available(self):
        links = [{"platform": "Windows", "url": "https://example.com/a.exe", "verified": True},
                 {"platform": "Mac", "url": "https://example.com/b.dmg", "verified": False}]
        p = Product.objects.create(name="X", download_links=links, lifecycle=Product.Lifecycle.COMING_SOON)
        self.assertEqual(p.verified_downloads, [])
        p.lifecycle = Product.Lifecycle.AVAILABLE
        self.assertEqual(len(p.verified_downloads), 1)

    def test_superuser_role_and_staff(self):
        self.assertEqual(self.superadmin.role, Role.SUPER_ADMIN)
        self.assertTrue(self.superadmin.is_staff)
        self.assertFalse(self.admin.is_staff)


class PublicContentTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        call_command("seed_site", stdout=io.StringIO())

    def test_drafts_hidden_publicly(self):
        Product.objects.create(name="Secret", status=S.DRAFT)
        Product.objects.create(name="Visible", status=S.PUBLISHED)
        res = self.client.get("/api/v1/products/")
        names = [p["name"] for p in res.json()["results"]]
        self.assertIn("Visible", names)
        self.assertNotIn("Secret", names)
        self.assertNotIn("Tavqen PDF", names)  # seeded draft candidate
        self.assertEqual(self.client.get("/api/v1/products/secret/").status_code, 404)

    def test_archived_hidden(self):
        Project.objects.create(title="Old", status=S.ARCHIVED)
        self.assertEqual(self.client.get("/api/v1/projects/old/").status_code, 404)

    def test_preview_requires_cms_user(self):
        Project.objects.create(title="Draft Work", status=S.DRAFT)
        self.assertEqual(self.client.get("/api/v1/projects/draft-work/?preview=1").status_code, 404)
        res = self.as_user(self.editor).get("/api/v1/projects/draft-work/?preview=1")
        self.assertEqual(res.status_code, 200)

    def test_product_detail_downloads_filtered(self):
        Product.objects.create(
            name="Viewer", status=S.PUBLISHED, lifecycle=Product.Lifecycle.AVAILABLE,
            download_links=[{"platform": "Windows", "url": "https://example.com/v.exe", "verified": True},
                            {"platform": "Linux", "url": "https://example.com/v.deb", "verified": False}],
        )
        data = self.client.get("/api/v1/products/viewer/").json()
        self.assertEqual([d["platform"] for d in data["downloads"]], ["Windows"])
        self.assertNotIn("download_links", data)

    def test_filters_and_search(self):
        Project.objects.create(title="Client One", kind="client", status=S.PUBLISHED)
        Project.objects.create(title="Lab Thing", kind="experimental", status=S.PUBLISHED)
        res = self.client.get("/api/v1/projects/?kind=client").json()
        self.assertEqual([p["title"] for p in res["results"]], ["Client One"])
        res = self.client.get("/api/v1/projects/?search=lab").json()
        self.assertEqual([p["title"] for p in res["results"]], ["Lab Thing"])

    def test_case_study_hidden_until_published(self):
        p = Project.objects.create(title="Study", status=S.PUBLISHED)
        CaseStudy.objects.create(project=p, title="CS", status=S.DRAFT)
        self.assertIsNone(self.client.get("/api/v1/projects/study/").json()["case_study"])

    def test_home_page_payload(self):
        res = self.client.get("/api/v1/pages/home/")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("philosophy", data["sections"])
        self.assertEqual(len(data["services"]), 8)
        self.assertEqual(data["featured_products"], [])

    def test_all_page_keys(self):
        for key in ["home", "what-we-build", "products", "projects", "about", "careers", "contact"]:
            self.assertEqual(self.client.get(f"/api/v1/pages/{key}/").status_code, 200, key)

    def test_unpublished_page_hidden(self):
        PageContent.objects.filter(key="about").update(status=S.DRAFT)
        self.assertEqual(self.client.get("/api/v1/pages/about/").status_code, 404)

    def test_navigation_and_settings(self):
        nav = self.client.get("/api/v1/navigation/").json()
        self.assertEqual(len(nav["header"]), 7)
        self.assertEqual(self.client.get("/api/v1/site-settings/").status_code, 200)

    def test_faqs_and_team_and_careers(self):
        self.assertEqual(len(self.client.get("/api/v1/faqs/").json()), 5)
        self.assertEqual(self.client.get("/api/v1/team/").json(), [])
        self.assertEqual(self.client.get("/api/v1/careers/").json(), [])

    def test_health(self):
        self.assertEqual(self.client.get("/api/v1/health/").json()["database"], "ok")

    def test_seed_is_idempotent_and_non_destructive(self):
        page = PageContent.objects.get(key="home")
        page.hero_title = "Edited by admin"
        page.save()
        Service.objects.filter(slug="game-development").delete()
        call_command("seed_site", stdout=io.StringIO())
        self.assertEqual(PageContent.objects.get(key="home").hero_title, "Edited by admin")
        self.assertFalse(Service.objects.filter(slug="game-development").exists())

    def test_confidential_endpoints_not_public(self):
        for url in ["/api/v1/admin/inquiries/", "/api/v1/admin/applications/", "/api/v1/admin/dashboard/",
                    "/api/v1/admin/products/", "/api/v1/admin/users/"]:
            self.assertIn(self.client.get(url).status_code, (401, 403), url)
        self.assertEqual(self.client.get("/api/v1/inquiries/").status_code, 405)


class SubmissionTests(BaseAPITest):
    def inquiry(self, **overrides):
        data = {
            "inquiry_type": "project", "name": "Ada Lovelace", "email": "ada@example.com",
            "project_type": "web", "description": "We need a new customer portal with integrations.",
            "preferred_contact": "email",
        }
        data.update(overrides)
        return self.client.post("/api/v1/inquiries/", data, format="json")

    def test_inquiry_stored(self):
        res = self.inquiry()
        self.assertEqual(res.status_code, 201, res.content)
        self.assertTrue(res.json()["reference"].startswith("INQ-"))
        self.assertEqual(ProjectInquiry.objects.count(), 1)

    def test_inquiry_validation(self):
        res = self.inquiry(email="nope", description="short", project_type="")
        self.assertEqual(res.status_code, 400)
        fields = res.json()["error"]["fields"]
        self.assertIn("email", fields)
        self.assertIn("description", fields)

    def test_project_type_required_for_project(self):
        self.assertEqual(self.inquiry(project_type="").status_code, 400)
        self.assertEqual(self.inquiry(inquiry_type="general", project_type="").status_code, 201)

    def test_phone_required_for_phone_contact(self):
        self.assertEqual(self.inquiry(preferred_contact="phone").status_code, 400)

    def test_honeypot_discards(self):
        res = self.inquiry(website="http://spam.example")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(ProjectInquiry.objects.count(), 0)

    def test_rate_limited(self):
        from apps.core.throttles import SubmissionThrottle

        SubmissionThrottle.THROTTLE_RATES = {"submissions": "2/hour"}
        try:
            self.assertEqual(self.inquiry().status_code, 201)
            self.assertEqual(self.inquiry().status_code, 201)
            self.assertEqual(self.inquiry().status_code, 429)
        finally:
            from rest_framework.settings import api_settings

            SubmissionThrottle.THROTTLE_RATES = api_settings.DEFAULT_THROTTLE_RATES

    def application(self, resume=None, **overrides):
        data = {
            "name": "Grace Hopper", "email": "grace@example.com",
            "cover_message": "I would love to contribute to your engineering team.",
            "consent": "true",
            "resume": resume or SimpleUploadedFile("cv.pdf", PDF, content_type="application/pdf"),
        }
        data.update(overrides)
        return self.client.post("/api/v1/applications/", data, format="multipart")

    def test_general_application(self):
        res = self.application()
        self.assertEqual(res.status_code, 201, res.content)
        app = JobApplication.objects.get()
        self.assertEqual(app.position, "General application")
        self.assertEqual(app.resume_original_name, "cv.pdf")

    def test_application_for_opening(self):
        JobOpening.objects.create(title="Frontend Engineer", status=S.PUBLISHED)
        res = self.application(opening="frontend-engineer")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(JobApplication.objects.get().position, "Frontend Engineer")

    def test_application_to_draft_opening_rejected(self):
        JobOpening.objects.create(title="Hidden Role", status=S.DRAFT)
        self.assertEqual(self.application(opening="hidden-role").status_code, 400)

    def test_resume_type_validated(self):
        bad = SimpleUploadedFile("cv.exe", b"MZ....", content_type="application/octet-stream")
        self.assertEqual(self.application(resume=bad).status_code, 400)
        fake_pdf = SimpleUploadedFile("cv.pdf", b"<html>not a pdf</html>", content_type="application/pdf")
        self.assertEqual(self.application(resume=fake_pdf).status_code, 400)

    @override_settings(RESUME_MAX_BYTES=100)
    def test_resume_size_limit(self):
        big = SimpleUploadedFile("cv.pdf", PDF + b"0" * 200, content_type="application/pdf")
        self.assertEqual(self.application(resume=big).status_code, 400)

    def test_consent_required(self):
        self.assertEqual(self.application(consent="false").status_code, 400)

    def test_resume_download_admin_only(self):
        self.application()
        app = JobApplication.objects.get()
        url = f"/api/v1/admin/applications/{app.pk}/resume/"
        self.assertIn(self.client.get(url).status_code, (401, 403))
        self.assertEqual(self.as_user(self.editor).get(url).status_code, 403)
        res = self.as_user(self.admin).get(url)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(b"".join(res.streaming_content), PDF)


class AuthTests(BaseAPITest):
    def test_login_requires_csrf_and_works(self):
        client = APIClient(enforce_csrf_checks=True)
        res = client.post("/api/v1/auth/login/", {"email": "admin@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, 403)  # no CSRF token
        client.get("/api/v1/auth/csrf/")
        token = client.cookies["csrftoken"].value
        res = client.post("/api/v1/auth/login/", {"email": "ADMIN@example.com", "password": PASSWORD},
                          format="json", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["role"], "ADMIN")
        self.assertEqual(client.get("/api/v1/auth/me/").status_code, 200)
        self.assertTrue(AuditLog.objects.filter(action="login").exists())

    def test_bad_login(self):
        res = self.client.post("/api/v1/auth/login/", {"email": "admin@example.com", "password": "wrong"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertTrue(AuditLog.objects.filter(action="login_failed").exists())

    def test_login_throttled(self):
        from apps.core.throttles import LoginThrottle

        LoginThrottle.THROTTLE_RATES = {"login": "3/hour"}
        try:
            for _ in range(3):
                self.client.post("/api/v1/auth/login/", {"email": "x@example.com", "password": "bad"}, format="json")
            res = self.client.post("/api/v1/auth/login/", {"email": "x@example.com", "password": "bad"}, format="json")
            self.assertEqual(res.status_code, 429)
        finally:
            from rest_framework.settings import api_settings

            LoginThrottle.THROTTLE_RATES = api_settings.DEFAULT_THROTTLE_RATES

    def test_inactive_user_cannot_login(self):
        self.editor.is_active = False
        self.editor.save()
        res = self.client.post("/api/v1/auth/login/", {"email": "editor@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_password_change(self):
        c = self.as_user(self.editor)
        res = c.post("/api/v1/auth/password/change/", {"current_password": "wrong", "new_password": "An0ther-Str0ng-Pass"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = c.post("/api/v1/auth/password/change/", {"current_password": PASSWORD, "new_password": "short"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = c.post("/api/v1/auth/password/change/", {"current_password": PASSWORD, "new_password": "An0ther-Str0ng-Pass"}, format="json")
        self.assertEqual(res.status_code, 204)
        self.editor.refresh_from_db()
        self.assertTrue(self.editor.check_password("An0ther-Str0ng-Pass"))

    def test_password_reset_flow(self):
        from django.contrib.auth.tokens import default_token_generator
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode

        self.assertEqual(self.client.post("/api/v1/auth/password/reset/", {"email": "nobody@example.com"}, format="json").status_code, 202)
        self.assertEqual(self.client.post("/api/v1/auth/password/reset/", {"email": "editor@example.com"}, format="json").status_code, 202)
        uid = urlsafe_base64_encode(force_bytes(self.editor.pk))
        token = default_token_generator.make_token(self.editor)
        res = self.client.post("/api/v1/auth/password/reset/confirm/", {"uid": uid, "token": "bad", "new_password": "Brand-New-Passw0rd"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post("/api/v1/auth/password/reset/confirm/", {"uid": uid, "token": token, "new_password": "Brand-New-Passw0rd"}, format="json")
        self.assertEqual(res.status_code, 204)
        self.editor.refresh_from_db()
        self.assertTrue(self.editor.check_password("Brand-New-Passw0rd"))

    def test_logout(self):
        self.client.login(email="admin@example.com", password=PASSWORD)
        self.assertEqual(self.client.post("/api/v1/auth/logout/").status_code, 204)
        self.assertEqual(self.client.get("/api/v1/auth/me/").status_code, 403)


class PermissionAndCrudTests(BaseAPITest):
    def test_admin_crud_and_publish(self):
        c = self.as_user(self.admin)
        res = c.post("/api/v1/admin/products/", {"name": "Tavqen Notes", "platforms": ["Windows"],
                                                 "features": [{"title": "Fast search", "description": ""}]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        pid, slug = res.json()["id"], res.json()["slug"]
        self.assertEqual(slug, "tavqen-notes")
        self.assertEqual(c.get(f"/api/v1/products/{slug}/").status_code, 404)  # draft, no preview flag
        self.assertEqual(c.get(f"/api/v1/products/{slug}/?preview=1").status_code, 200)
        anon = APIClient()
        self.assertEqual(anon.get(f"/api/v1/products/{slug}/").status_code, 404)
        self.assertEqual(c.post(f"/api/v1/admin/products/{pid}/publish/").status_code, 200)
        self.assertEqual(anon.get(f"/api/v1/products/{slug}/").status_code, 200)
        self.assertEqual(c.post(f"/api/v1/admin/products/{pid}/unpublish/").status_code, 200)
        self.assertEqual(anon.get(f"/api/v1/products/{slug}/").status_code, 404)
        self.assertEqual(c.patch(f"/api/v1/admin/products/{pid}/", {"tagline": "Notes"}, format="json").status_code, 200)
        self.assertEqual(c.delete(f"/api/v1/admin/products/{pid}/").status_code, 204)
        actions = list(AuditLog.objects.filter(resource="products").values_list("action", flat=True))
        for a in ["create", "publish", "unpublish", "update", "delete"]:
            self.assertIn(a, actions)

    def test_blank_optional_fields_accepted(self):
        # The CMS form sends empty strings for untouched optional fields.
        res = self.as_user(self.admin).post(
            "/api/v1/admin/products/",
            {"name": "Blank Fields", "slug": "", "website_url": "", "accent_color": "", "platforms": [], "features": []},
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["slug"], "blank-fields")

    def test_json_field_validation(self):
        c = self.as_user(self.admin)
        res = c.post("/api/v1/admin/products/", {"name": "Bad", "platforms": "Windows"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = c.post("/api/v1/admin/products/", {"name": "Bad", "download_links": [{"url": "javascript:alert(1)"}]}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_editor_can_draft_but_not_publish_or_delete(self):
        c = self.as_user(self.editor)
        res = c.post("/api/v1/admin/projects/", {"title": "Draft Case"}, format="json")
        self.assertEqual(res.status_code, 201)
        pid = res.json()["id"]
        self.assertEqual(c.patch(f"/api/v1/admin/projects/{pid}/", {"summary": "ok"}, format="json").status_code, 200)
        self.assertEqual(c.patch(f"/api/v1/admin/projects/{pid}/", {"status": "published"}, format="json").status_code, 403)
        self.assertEqual(c.post(f"/api/v1/admin/projects/{pid}/publish/").status_code, 403)
        self.assertEqual(c.post("/api/v1/admin/projects/", {"title": "Sneaky", "status": "published"}, format="json").status_code, 403)
        self.assertEqual(c.delete(f"/api/v1/admin/projects/{pid}/").status_code, 403)
        Project.objects.filter(pk=pid).update(status=S.PUBLISHED)
        self.assertEqual(c.patch(f"/api/v1/admin/projects/{pid}/", {"summary": "edit live"}, format="json").status_code, 403)

    def test_editor_restricted_modules(self):
        c = self.as_user(self.editor)
        self.assertEqual(c.get("/api/v1/admin/inquiries/").status_code, 403)
        self.assertEqual(c.get("/api/v1/admin/applications/").status_code, 403)
        self.assertEqual(c.get("/api/v1/admin/users/").status_code, 403)
        self.assertEqual(c.get("/api/v1/admin/settings/").status_code, 200)
        self.assertEqual(c.patch("/api/v1/admin/settings/", {"tagline": "x"}, format="json").status_code, 403)
        self.assertEqual(c.post("/api/v1/admin/navigation/", {"label": "X", "url": "/x"}, format="json").status_code, 403)
        dash = c.get("/api/v1/admin/dashboard/").json()
        self.assertNotIn("inquiries", dash["counts"])

    def test_admin_manages_staff_but_not_super_admins(self):
        # Team permission management: ADMIN manages staff accounts (users.manage), but only a
        # super admin may create, change or delete super administrators.
        c = self.as_user(self.admin)
        self.assertEqual(c.get("/api/v1/admin/users/").status_code, 200)
        res = c.post("/api/v1/admin/users/", {"email": "boss@example.com", "role": "SUPER_ADMIN", "password": "N3w-Editor-Password"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(c.patch(f"/api/v1/admin/users/{self.superadmin.pk}/", {"first_name": "X"}, format="json").status_code, 400)
        self.assertEqual(c.delete(f"/api/v1/admin/users/{self.superadmin.pk}/").status_code, 403)
        self.assertEqual(c.patch(f"/api/v1/admin/users/{self.editor.pk}/", {"first_name": "Ed"}, format="json").status_code, 200)
        self.assertEqual(self.as_user(self.editor).get("/api/v1/admin/users/").status_code, 403)

    def test_superadmin_manages_users(self):
        c = self.as_user(self.superadmin)
        res = c.post("/api/v1/admin/users/", {"email": "new@example.com", "role": "EDITOR", "password": "weak"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = c.post("/api/v1/admin/users/", {"email": "new@example.com", "role": "EDITOR", "password": "N3w-Editor-Password"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertNotIn("password", res.json())
        uid = res.json()["id"]
        self.assertEqual(c.patch(f"/api/v1/admin/users/{uid}/", {"role": "ADMIN"}, format="json").status_code, 200)
        self.assertEqual(c.patch(f"/api/v1/admin/users/{self.superadmin.pk}/", {"role": "EDITOR"}, format="json").status_code, 400)
        self.assertEqual(c.delete(f"/api/v1/admin/users/{self.superadmin.pk}/").status_code, 400)

    def test_inquiry_management(self):
        inq = ProjectInquiry.objects.create(name="A", email="a@example.com", description="x" * 30)
        c = self.as_user(self.admin)
        res = c.patch(f"/api/v1/admin/inquiries/{inq.pk}/", {"status": "in_progress", "internal_notes": "Called", "email": "hack@example.com"}, format="json")
        self.assertEqual(res.status_code, 200)
        inq.refresh_from_db()
        self.assertEqual(inq.status, "in_progress")
        self.assertEqual(inq.email, "a@example.com")  # read-only

    def test_dashboard_real_counts(self):
        Product.objects.create(name="P1", status=S.PUBLISHED)
        Product.objects.create(name="P2")
        ProjectInquiry.objects.create(name="A", email="a@example.com", description="x" * 30)
        data = self.as_user(self.admin).get("/api/v1/admin/dashboard/").json()
        self.assertEqual(data["counts"]["products"], {"total": 2, "published": 1, "draft": 1})
        self.assertEqual(data["counts"]["inquiries"], {"total": 1, "new": 1})

    def test_category_and_related_crud(self):
        c = self.as_user(self.admin)
        cat = c.post("/api/v1/admin/product-categories/", {"name": "Developer Tools"}, format="json").json()
        self.assertEqual(cat["slug"], "developer-tools")
        p1 = Product.objects.create(name="A1")
        res = c.post("/api/v1/admin/products/", {"name": "B1", "category": cat["id"], "related_products": [p1.pk]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertIn(Product.objects.get(name="B1"), p1.related_products.all())  # symmetrical
        self.assertEqual(c.post(f"/api/v1/admin/product-categories/{cat['id']}/publish/").status_code, 404)

    def test_navigation_url_validation(self):
        c = self.as_user(self.admin)
        self.assertEqual(c.post("/api/v1/admin/navigation/", {"label": "X", "url": "javascript:alert(1)"}, format="json").status_code, 400)
        self.assertEqual(c.post("/api/v1/admin/navigation/", {"label": "X", "url": "/x"}, format="json").status_code, 201)

    def test_faq_and_team_and_jobs_crud(self):
        c = self.as_user(self.admin)
        for url, payload in [
            ("/api/v1/admin/faqs/", {"question": "Q?", "answer": "A."}),
            ("/api/v1/admin/team/", {"name": "Jane Doe", "position": "Engineer", "skills": ["Python"]}),
            ("/api/v1/admin/careers/", {"title": "Designer", "requirements": ["Portfolio"]}),
            ("/api/v1/admin/services/", {"title": "Consulting", "technologies": []}),
            ("/api/v1/admin/legal/", {"title": "Cookies", "body": "Text"}),
            ("/api/v1/admin/seo/", {"path": "about/", "title": "About us"}),
        ]:
            res = c.post(url, payload, format="json")
            self.assertEqual(res.status_code, 201, (url, res.content))
        self.assertEqual(c.post("/api/v1/admin/seo/", {"path": "/about", "title": "dup"}, format="json").status_code, 400)


class MediaTests(BaseAPITest):
    def upload(self, client, name="photo.png", content=None, ctype="image/png"):
        f = SimpleUploadedFile(name, content if content is not None else png_bytes(), content_type=ctype)
        return client.post("/api/v1/admin/media/", {"file": f, "alt_text": "A purple rectangle"}, format="multipart")

    def test_upload_converts_to_webp(self):
        res = self.upload(self.as_user(self.editor))
        self.assertEqual(res.status_code, 201, res.content)
        asset = MediaAsset.objects.get()
        self.assertEqual(asset.mime_type, "image/webp")
        self.assertTrue(asset.file.name.endswith(".webp"))
        self.assertEqual((asset.width, asset.height), (64, 48))
        self.assertEqual(asset.original_filename, "photo.png")

    def test_rejects_non_images_and_svg(self):
        c = self.as_user(self.admin)
        self.assertEqual(self.upload(c, "x.svg", b"<svg onload='alert(1)'/>", "image/svg+xml").status_code, 400)
        self.assertEqual(self.upload(c, "x.png", b"not an image").status_code, 400)
        self.assertEqual(self.upload(c, "x.jpg", png_bytes(), "image/jpeg").status_code, 400)  # content mismatch

    @override_settings(MEDIA_MAX_IMAGE_BYTES=50)
    def test_size_limit(self):
        self.assertEqual(self.upload(self.as_user(self.admin)).status_code, 400)

    def test_large_images_downscaled(self):
        res = self.upload(self.as_user(self.admin), content=png_bytes((3000, 1500)))
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["width"], 2560)

    def test_replace_and_delete(self):
        c = self.as_user(self.admin)
        mid = self.upload(c).json()["id"]
        old = MediaAsset.objects.get(pk=mid).file.name
        f = SimpleUploadedFile("new.png", png_bytes((10, 10)), content_type="image/png")
        res = c.patch(f"/api/v1/admin/media/{mid}/", {"file": f}, format="multipart")
        self.assertEqual(res.status_code, 200)
        asset = MediaAsset.objects.get(pk=mid)
        self.assertNotEqual(asset.file.name, old)
        self.assertFalse(asset.file.storage.exists(old))
        self.assertEqual(c.delete(f"/api/v1/admin/media/{mid}/").status_code, 204)
        self.assertFalse(asset.file.storage.exists(asset.file.name))

    def test_media_attached_to_product(self):
        c = self.as_user(self.admin)
        mid = self.upload(c).json()["id"]
        res = c.post("/api/v1/admin/products/", {"name": "Pic", "cover": mid, "status": "published",
                                                 "screenshots": [{"media": mid, "caption": "Main"}]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        data = APIClient().get("/api/v1/products/pic/").json()
        self.assertEqual(data["cover"]["alt_text"], "A purple rectangle")
        self.assertEqual(data["screenshots"][0]["caption"], "Main")


class SeoSurfaceTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        call_command("seed_site", stdout=io.StringIO())

    def test_robots(self):
        res = self.client.get("/robots.txt")
        self.assertContains(res, "Disallow: /admin/")
        self.assertContains(res, "Sitemap:")

    def test_sitemap_lists_only_published(self):
        Product.objects.create(name="Live", status=S.PUBLISHED)
        res = self.client.get("/sitemap.xml")
        body = res.content.decode()
        self.assertIn("/products/live", body)
        self.assertIn("/what-we-build", body)
        self.assertNotIn("tavqen-pdf", body)

    def test_meta_resolution(self):
        from config.seo_views import resolve_meta

        Product.objects.create(name="Lens", summary="Image utility", status=S.PUBLISHED)
        meta = resolve_meta("/products/lens")
        self.assertIn("Lens", meta["title"])
        self.assertEqual(meta["description"], "Image utility")
        self.assertTrue(resolve_meta("/admin/login")["noindex"])

    def test_spa_index_injection(self):
        import pathlib

        d = pathlib.Path(tempfile.mkdtemp())
        (d / "index.html").write_text("<html><head><!--seo:start--><title>x</title><!--seo:end--></head><body></body></html>", encoding="utf-8")
        with override_settings(FRONTEND_DIST=d):
            res = self.client.get("/about")
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, "About | Tavqen Technology")
        self.assertContains(res, 'property="og:title"')
        shutil.rmtree(d, ignore_errors=True)


class CommandTests(BaseAPITest):
    def test_backup_db(self):
        # Test DB is in-memory, so point the command at a real temporary SQLite file.
        import pathlib
        import sqlite3

        d = pathlib.Path(tempfile.mkdtemp())
        db = d / "src.sqlite3"
        conn = sqlite3.connect(db)
        conn.execute("create table t (x int)")
        conn.execute("insert into t values (1)")
        conn.commit()
        conn.close()
        from django.conf import settings

        orig = settings.DATABASES["default"]["NAME"]
        settings.DATABASES["default"]["NAME"] = db
        try:
            out = io.StringIO()
            call_command("backup_db", dest=str(d / "bk"), keep=1, stdout=out)
            call_command("backup_db", dest=str(d / "bk"), keep=1, stdout=io.StringIO())
        finally:
            settings.DATABASES["default"]["NAME"] = orig
        files = list((d / "bk").glob("*.gz"))
        self.assertEqual(len(files), 1)
        shutil.rmtree(d, ignore_errors=True)

    def test_create_admin(self):
        import os

        os.environ["DJANGO_ADMIN_PASSWORD"] = "Cmd-Created-Passw0rd"
        try:
            call_command("create_admin", email="Owner@Example.com", no_input=True, stdout=io.StringIO())
        finally:
            del os.environ["DJANGO_ADMIN_PASSWORD"]
        u = User.objects.get(email="owner@example.com")
        self.assertEqual(u.role, Role.SUPER_ADMIN)
        self.assertTrue(u.check_password("Cmd-Created-Passw0rd"))

    def test_migrations_are_complete(self):
        out = io.StringIO()
        call_command("makemigrations", "--check", "--dry-run", stdout=out)
