"""Team-based roles and granular permissions (apps.core.access).

Covers the catalogue, role defaults (including the unchanged EDITOR role), individual
grants, server-side enforcement per team, assigned-only Client Portal scoping (no IDOR),
staff management rules and the /auth/me/ payload.
"""

from __future__ import annotations

import shutil
import tempfile

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import get_resolver
from rest_framework.permissions import AllowAny
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.audit.models import AuditLog
from apps.client_portal.models import ClientOrganization, ClientProject, SupportTicket

from .access import ALL_PERMISSIONS, GRANTABLE, ROLE_DEFAULTS, effective_permissions, has_perm

PASSWORD = "Str0ng-Passw0rd!x"
TMP_PRIVATE = tempfile.mkdtemp(prefix="tavqen-access-test-")
CP = "/api/v1/admin/clients"


def api(user) -> APIClient:
    c = APIClient()
    c.force_authenticate(user)
    return c


class CatalogueTests(TestCase):
    def test_role_defaults_only_use_grantable_permissions(self):
        for role, perms in ROLE_DEFAULTS.items():
            self.assertTrue(perms <= GRANTABLE, role)
        self.assertNotIn("users.manage", GRANTABLE)
        self.assertIn("users.manage", ALL_PERMISSIONS)

    def test_teams_do_not_get_broad_access(self):
        # No team role receives financial, CRM, client or staff-management rights by accident.
        self.assertFalse({p for p in ROLE_DEFAULTS[Role.SEO_TEAM] if p.split(".")[0] in {"leads", "proposals", "client_invoices", "inquiries", "users", "audit_log"}})
        self.assertFalse({p for p in ROLE_DEFAULTS[Role.CONTENT_TEAM] if p.startswith(("leads.", "proposals.", "client_", "inquiries.", "audit_log."))})
        self.assertFalse({p for p in ROLE_DEFAULTS[Role.SUPPORT_TEAM] if p.startswith(("leads.", "proposals.", "client_invoices.", "client_organizations."))})
        self.assertNotIn("proposals.approve", ROLE_DEFAULTS[Role.SALES_TEAM])
        self.assertFalse({p for p in ROLE_DEFAULTS[Role.SALES_TEAM] if p.startswith(("seo.", "audit_log.", "site_settings.manage"))})

    def test_every_admin_api_route_is_protected(self):
        """Nothing under /api/v1/admin/ is reachable without a staff permission check."""
        def walk(patterns, prefix=""):
            for p in patterns:
                if hasattr(p, "url_patterns"):
                    yield from walk(p.url_patterns, prefix + str(p.pattern))
                else:
                    cb = p.callback  # viewsets: .cls; APIViews and @api_view functions: .view_class
                    yield prefix + str(p.pattern), getattr(cb, "cls", None) or getattr(cb, "view_class", None)

        checked = 0
        for route, view in walk(get_resolver().url_patterns):
            if not route.startswith("api/v1/admin/"):
                continue
            self.assertIsNotNone(view, route)
            classes = list(view.permission_classes)
            self.assertTrue(classes, route)
            self.assertNotIn(AllowAny, classes, route)
            checked += 1
        self.assertGreater(checked, 50)


class RoleDefaultsTests(TestCase):
    def setUp(self):
        self.users = {r: User.objects.create_user(f"{r.lower()}@example.com", PASSWORD, role=r) for r in
                      (Role.ADMIN, Role.EDITOR, Role.SEO_TEAM, Role.SALES_TEAM, Role.CONTENT_TEAM, Role.SUPPORT_TEAM, Role.CLIENT)}

    def test_admin_has_everything_and_client_nothing(self):
        self.assertEqual(effective_permissions(self.users[Role.ADMIN]), ALL_PERMISSIONS)
        self.assertEqual(effective_permissions(self.users[Role.CLIENT]), frozenset())

    def test_client_grants_are_ignored_and_cleared(self):
        client = self.users[Role.CLIENT]
        client.extra_permissions = ["leads.view"]
        client.save()
        client.refresh_from_db()
        self.assertEqual(client.extra_permissions, [])
        User.objects.filter(pk=client.pk).update(extra_permissions=["leads.view"])  # even if written directly
        self.assertFalse(has_perm(User.objects.get(pk=client.pk), "leads.view"))

    def test_editor_keeps_its_original_rights(self):
        e = self.users[Role.EDITOR]
        for allowed in ("services.create", "services.edit", "pages.edit", "seo.edit", "media.create", "legal.view"):
            self.assertTrue(has_perm(e, allowed), allowed)
        for denied in ("services.delete", "services.publish", "legal.edit", "inquiries.view", "leads.view",
                       "client_projects.view", "site_settings.manage_settings", "users.manage", "seo.publish"):
            self.assertFalse(has_perm(e, denied), denied)

    def test_inactive_staff_have_nothing(self):
        u = self.users[Role.SALES_TEAM]
        u.is_active = False
        u.save()
        self.assertEqual(effective_permissions(u), frozenset())

    def test_team_members_can_sign_in(self):
        for role in (Role.SEO_TEAM, Role.SALES_TEAM, Role.CONTENT_TEAM, Role.SUPPORT_TEAM):
            c = APIClient(enforce_csrf_checks=False)
            res = c.post("/api/v1/auth/login/", {"email": f"{role.lower()}@example.com", "password": PASSWORD}, format="json")
            self.assertEqual(res.status_code, 200, (role, res.content))
            self.assertEqual(res.json()["role"], role)
            self.assertEqual(sorted(res.json()["grants"]), sorted(ROLE_DEFAULTS[role]))
        res = APIClient().post("/api/v1/auth/login/", {"email": "client@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, 400)


@override_settings(PRIVATE_MEDIA_ROOT=TMP_PRIVATE, EMAIL_ENABLED=False)
class EnforcementTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_PRIVATE, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN)
        self.seo = User.objects.create_user("seo@example.com", PASSWORD, role=Role.SEO_TEAM)
        self.sales = User.objects.create_user("sales@example.com", PASSWORD, role=Role.SALES_TEAM)
        self.content = User.objects.create_user("content@example.com", PASSWORD, role=Role.CONTENT_TEAM)
        self.support = User.objects.create_user("support@example.com", PASSWORD, role=Role.SUPPORT_TEAM)
        self.org = ClientOrganization.objects.create(organization_name="Acme", primary_contact_name="A", primary_contact_email="a@acme.test",
                                                     organization_status=ClientOrganization.Status.ACTIVE)

    def grant(self, user, *codes):
        res = api(self.admin).patch(f"/api/v1/admin/users/{user.pk}/", {"extra_permissions": sorted(set(user.extra_permissions) | set(codes))}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        user.refresh_from_db()

    # ---- SEO team ----------------------------------------------------------
    def test_seo_team(self):
        c = api(self.seo)
        self.assertEqual(c.get("/api/v1/admin/seo/overview/").status_code, 200)
        self.assertEqual(c.get("/api/v1/admin/seo/bulk/export/").status_code, 200)
        self.assertEqual(c.patch("/api/v1/admin/seo/settings/", {}, format="json").status_code, 200)
        self.assertEqual(c.get("/api/v1/admin/pages/").status_code, 200)  # read website content
        self.assertEqual(c.post("/api/v1/admin/services/", {"title": "X", "technologies": []}, format="json").status_code, 403)
        for denied in ("/api/v1/admin/crm/leads/", "/api/v1/admin/proposals/proposals/", f"{CP}/invoices/",
                       f"{CP}/organizations/", "/api/v1/admin/inquiries/", "/api/v1/admin/users/", "/api/v1/admin/audit-log/"):
            self.assertEqual(c.get(denied).status_code, 403, denied)

    # ---- Content team ------------------------------------------------------
    def test_content_team_and_live_grant(self):
        c = api(self.content)
        res = c.post("/api/v1/admin/services/", {"title": "Consulting", "technologies": [], "status": "published"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)  # content team publishes
        sid = res.json()["id"]
        self.assertEqual(c.delete(f"/api/v1/admin/services/{sid}/").status_code, 403)
        self.assertEqual(c.get("/api/v1/admin/seo/overview/").status_code, 200)  # SEO metadata read/edit
        self.assertEqual(c.patch("/api/v1/admin/seo/settings/", {}, format="json").status_code, 403)
        for denied in ("/api/v1/admin/crm/leads/", f"{CP}/projects/", "/api/v1/admin/inquiries/"):
            self.assertEqual(c.get(denied).status_code, 403, denied)
        # An individual grant takes effect on the next request; revoking removes it again.
        self.grant(self.content, "services.delete")
        self.assertEqual(api(User.objects.get(pk=self.content.pk)).delete(f"/api/v1/admin/services/{sid}/").status_code, 204)
        self.grant(self.content, "leads.view")
        self.assertEqual(api(User.objects.get(pk=self.content.pk)).get("/api/v1/admin/crm/leads/").status_code, 200)
        api(self.admin).patch(f"/api/v1/admin/users/{self.content.pk}/", {"extra_permissions": []}, format="json")
        self.assertEqual(api(User.objects.get(pk=self.content.pk)).get("/api/v1/admin/crm/leads/").status_code, 403)

    # ---- Sales team --------------------------------------------------------
    def test_sales_team(self):
        c = api(self.sales)
        lead = c.post("/api/v1/admin/crm/leads/", {"contact_name": "Lia", "email": "lia@x.test", "source": "REFERRAL"}, format="json")
        self.assertEqual(lead.status_code, 201, lead.content)
        prop = c.post("/api/v1/admin/proposals/proposals/", {"lead": lead.json()["id"]}, format="json")
        self.assertEqual(prop.status_code, 201, prop.content)
        pid = prop.json()["id"]
        self.assertNotIn("APPROVED", [t["value"] for t in prop.json()["actions"]["transitions"]])
        # Internal approval is a separate (manager) permission, checked before the workflow.
        self.assertEqual(c.post(f"/api/v1/admin/proposals/proposals/{pid}/transition/", {"to_status": "APPROVED"}, format="json").status_code, 403)
        self.grant(self.sales, "proposals.approve")
        res = api(User.objects.get(pk=self.sales.pk)).post(f"/api/v1/admin/proposals/proposals/{pid}/transition/", {"to_status": "APPROVED"}, format="json")
        self.assertEqual(res.status_code, 400)  # now allowed, but not a valid step from Draft
        # Client onboarding is available; invoices are read-only; SEO and staff admin are not.
        self.assertEqual(c.get(f"{CP}/organizations/").status_code, 200)
        self.assertEqual(c.get(f"{CP}/invoices/").status_code, 200)
        self.assertEqual(c.post(f"{CP}/invoices/", {"organization": self.org.pk}, format="json").status_code, 403)
        self.assertEqual(c.get("/api/v1/admin/inquiries/").status_code, 200)
        self.assertEqual(c.delete("/api/v1/admin/inquiries/1/").status_code, 403)
        for denied in ("/api/v1/admin/seo/overview/", "/api/v1/admin/users/", "/api/v1/admin/audit-log/", f"{CP}/support/"):
            self.assertEqual(c.get(denied).status_code, 403, denied)
        # Leads can be assigned to sales staff, never to staff without lead access.
        lid = lead.json()["id"]
        self.assertEqual(c.post(f"/api/v1/admin/crm/leads/{lid}/assign/", {"assigned_to": self.sales.pk}, format="json").status_code, 200)
        self.assertEqual(c.post(f"/api/v1/admin/crm/leads/{lid}/assign/", {"assigned_to": self.seo.pk}, format="json").status_code, 400)

    # ---- Support team (assigned scope, no IDOR) -----------------------------
    def test_support_team_sees_only_assigned_projects(self):
        a = ClientProject.objects.create(organization=self.org, project_name="Assigned")
        b = ClientProject.objects.create(organization=self.org, project_name="Other")
        a.assigned_staff.add(self.support)
        staff = api(self.admin)
        docs = {}
        for project in (a, b):
            res = staff.post(f"{CP}/documents/", {"organization": self.org.pk, "project": project.pk, "title": project.project_name,
                                                  "file": SimpleUploadedFile("f.pdf", b"%PDF-1.4 x", content_type="application/pdf")}, format="multipart")
            self.assertEqual(res.status_code, 201, res.content)
            docs[project.pk] = res.json()["id"]
        ticket = SupportTicket.objects.create(organization=self.org, subject="Help", description="Please")

        c = api(self.support)
        self.assertEqual([p["id"] for p in c.get(f"{CP}/projects/").json()["results"]], [a.pk])
        self.assertEqual(c.get(f"{CP}/projects/{b.pk}/").status_code, 404)
        self.assertEqual([d["id"] for d in c.get(f"{CP}/documents/").json()["results"]], [docs[a.pk]])
        self.assertEqual(c.get(f"{CP}/documents/{docs[b.pk]}/download/").status_code, 404)
        self.assertEqual(c.get(f"{CP}/documents/{docs[a.pk]}/download/").status_code, 200)
        self.assertEqual(c.patch(f"{CP}/projects/{a.pk}/", {"project_name": "X"}, format="json").status_code, 403)
        # Support tickets: full access, including replies.
        self.assertEqual(c.get(f"{CP}/support/").status_code, 200)
        self.assertEqual(c.post(f"{CP}/support/{ticket.pk}/reply/", {"message": "On it"}, format="json").status_code, 201)
        for denied in (f"{CP}/invoices/", f"{CP}/organizations/", f"{CP}/invitations/", "/api/v1/admin/crm/leads/", "/api/v1/admin/pages/"):
            self.assertEqual(c.get(denied).status_code, 403, denied)
        overview = c.get(f"{CP}/overview/").json()
        self.assertNotIn("outstanding_invoices", overview)
        self.assertEqual(overview["active_projects"], 1)
        # Activity: support sees ticket and assigned-project entries, never invoices or other projects.
        resources = {(e["resource"], e["object_id"]) for e in c.get(f"{CP}/activity/").json()["results"]}
        self.assertIn(("client-document", str(docs[a.pk])), resources)
        self.assertNotIn(("client-document", str(docs[b.pk])), resources)


class StaffManagementTests(TestCase):
    def setUp(self):
        self.superadmin = User.objects.create_superuser("super@example.com", PASSWORD)
        self.admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN)
        self.sales = User.objects.create_user("sales@example.com", PASSWORD, role=Role.SALES_TEAM)

    def test_admin_creates_team_member_with_grants(self):
        res = api(self.admin).post("/api/v1/admin/users/", {"email": "new@example.com", "role": "SUPPORT_TEAM", "password": "N3w-Support-Passw0rd",
                                                            "extra_permissions": ["client_invoices.view"]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertIn("client_invoices.view", res.json()["effective_permissions"])
        self.assertIn("client_support.edit", res.json()["effective_permissions"])

    def test_invalid_or_privileged_grants_rejected(self):
        c = api(self.admin)
        for bad in (["users.manage"], ["nonsense.view"], ["leads.fly"]):
            self.assertEqual(c.patch(f"/api/v1/admin/users/{self.sales.pk}/", {"extra_permissions": bad}, format="json").status_code, 400, bad)
        self.assertEqual(c.patch(f"/api/v1/admin/users/{self.sales.pk}/", {"role": "CLIENT"}, format="json").status_code, 400)

    def test_team_members_cannot_manage_permissions_and_nobody_edits_their_own(self):
        self.assertEqual(api(self.sales).get("/api/v1/admin/users/").status_code, 403)
        self.assertEqual(api(self.sales).patch(f"/api/v1/admin/users/{self.sales.pk}/", {"extra_permissions": ["seo.view"]}, format="json").status_code, 403)
        res = api(self.admin).patch(f"/api/v1/admin/users/{self.admin.pk}/", {"extra_permissions": ["seo.view"]}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_permission_changes_are_audited(self):
        api(self.admin).patch(f"/api/v1/admin/users/{self.sales.pk}/", {"extra_permissions": ["proposals.approve"]}, format="json")
        log = AuditLog.objects.filter(resource="users", object_id=str(self.sales.pk)).latest("created_at")
        self.assertEqual(log.changes["granted"], ["proposals.approve"])
        api(self.admin).patch(f"/api/v1/admin/users/{self.sales.pk}/", {"extra_permissions": []}, format="json")
        log = AuditLog.objects.filter(resource="users", object_id=str(self.sales.pk)).latest("created_at")
        self.assertEqual(log.changes["revoked"], ["proposals.approve"])

    def test_deactivation_takes_effect(self):
        api(self.admin).patch(f"/api/v1/admin/users/{self.sales.pk}/", {"is_active": False}, format="json")
        self.assertEqual(api(User.objects.get(pk=self.sales.pk)).get("/api/v1/admin/crm/leads/").status_code, 403)

    def test_catalogue(self):
        data = api(self.admin).get("/api/v1/admin/users/catalogue/").json()
        self.assertEqual([c["label"] for c in data["categories"]],
                         ["Website content", "Products", "Portfolio", "Inbox & careers", "Sales", "Client Portal", "SEO", "System"])
        self.assertIn("SALES_TEAM", data["role_defaults"])
        self.assertNotIn("CLIENT", [r["value"] for r in data["roles"]])
