"""Client Portal security and workflow tests.

Run with:  python manage.py test apps.client_portal
(Uses the in-memory test database and temporary private storage.)
"""

from __future__ import annotations

import shutil
import tempfile
from datetime import timedelta

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User

from . import services
from .models import ClientInvitation, ClientMembership, ClientOrganization, ClientRole

PASSWORD = "Str0ng-Passw0rd!x"
TMP_PRIVATE = tempfile.mkdtemp(prefix="tavqen-client-test-")
A = "/api/v1/admin/clients"
C = "/api/v1/client"


@override_settings(PRIVATE_MEDIA_ROOT=TMP_PRIVATE, EMAIL_ENABLED=False)
class ClientPortalTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_PRIVATE, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user("admin@tavqen.test", PASSWORD, role=Role.ADMIN)
        self.editor = User.objects.create_user("editor@tavqen.test", PASSWORD, role=Role.EDITOR)
        self.staff = APIClient()
        self.staff.force_authenticate(self.admin)
        self.org_a = self._org("ABC Technologies")
        self.org_b = self._org("Beta Corp")

    # ---- helpers ---------------------------------------------------------
    def _org(self, name, active=True):
        return ClientOrganization.objects.create(
            organization_name=name, primary_contact_name="X", primary_contact_email=f"x@{name[:3].lower()}.test",
            organization_status=ClientOrganization.Status.ACTIVE if active else ClientOrganization.Status.PENDING,
        )

    def _invite(self, org, email, role=ClientRole.MEMBER, raw="tok"):
        raw = f"{raw}-{email}"
        ClientInvitation.objects.create(
            organization=org, email=email, invited_role=role, token_hash=services.hash_token(raw),
            expires_at=timezone.now() + timedelta(hours=48),
        )
        return raw

    def _join(self, org, email, role=ClientRole.MEMBER):
        raw = self._invite(org, email, role)
        client = APIClient()
        res = client.post(f"{C}/invitations/accept/", {"token": raw, "first_name": "T", "password": PASSWORD, "accept_terms": True}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        return client

    def _project(self, org, visible=True):
        res = self.staff.post(f"{A}/projects/", {"organization": org.pk, "project_name": f"P {org.pk}", "visibility": "CLIENT" if visible else "INTERNAL"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()

    # ---- onboarding ------------------------------------------------------
    def test_inquiry_does_not_create_client_account(self):
        self.client.post("/api/v1/inquiries/", {"name": "P", "email": "p@x.test", "message": "Hello there, we need an app."}, format="json")
        self.assertFalse(User.objects.filter(email="p@x.test").exists())

    def test_pending_org_cannot_be_invited(self):
        org = self._org("Pending", active=False)
        res = self.staff.post(f"{A}/invitations/", {"organization": org.pk, "email": "a@p.test", "invited_role": "MEMBER"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_token_is_hashed_and_first_member_becomes_owner(self):
        res = self.staff.post(f"{A}/invitations/", {"organization": self.org_a.pk, "email": "rahul@abc.test", "invited_role": "MEMBER"}, format="json")
        self.assertEqual(res.status_code, 201)
        raw = res.json()["manual_link"].rsplit("/", 1)[1]
        self.assertFalse(ClientInvitation.objects.filter(token_hash=raw).exists())
        client = APIClient()
        res = client.post(f"{C}/invitations/accept/", {"token": raw, "first_name": "Rahul", "password": PASSWORD, "accept_terms": True}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["membership"]["role"], ClientRole.OWNER)
        self.assertEqual(User.objects.get(email="rahul@abc.test").role, Role.CLIENT)

    def test_invitation_single_use_expired_and_revoked(self):
        raw = self._invite(self.org_a, "a@abc.test")
        body = {"token": raw, "first_name": "A", "password": PASSWORD, "accept_terms": True}
        self.assertEqual(APIClient().post(f"{C}/invitations/accept/", body, format="json").status_code, 201)
        self.assertEqual(APIClient().post(f"{C}/invitations/accept/", body, format="json").status_code, 400)
        expired = self._invite(self.org_a, "e@abc.test")
        ClientInvitation.objects.filter(email="e@abc.test").update(expires_at=timezone.now() - timedelta(minutes=1))
        self.assertEqual(APIClient().post(f"{C}/invitations/verify/", {"token": expired}, format="json").status_code, 400)
        revoked = self._invite(self.org_a, "r@abc.test")
        ClientInvitation.objects.filter(email="r@abc.test").update(status=ClientInvitation.Status.REVOKED)
        self.assertEqual(APIClient().post(f"{C}/invitations/verify/", {"token": revoked}, format="json").status_code, 400)

    def test_staff_email_cannot_be_invited(self):
        res = self.staff.post(f"{A}/invitations/", {"organization": self.org_a.pk, "email": self.editor.email, "invited_role": "MEMBER"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_owner_cannot_invite_owner_or_escalate(self):
        owner = self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        res = owner.post(f"{C}/organization/invitations/", {"email": "x@abc.test", "invited_role": ClientRole.OWNER}, format="json")
        self.assertEqual(res.status_code, 400)
        member = self._join(self.org_a, "m@abc.test")
        m = ClientMembership.objects.get(user__email="m@abc.test")
        res = owner.post(f"{C}/organization/members/{m.pk}/role/", {"role": ClientRole.OWNER}, format="json")
        self.assertEqual(res.status_code, 400)
        res = member.post(f"{C}/organization/invitations/", {"email": "y@abc.test", "invited_role": ClientRole.MEMBER}, format="json")
        self.assertEqual(res.status_code, 403)

    # ---- isolation -------------------------------------------------------
    def test_cross_organization_access_is_blocked(self):
        owner_a = self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        self._join(self.org_b, "owner@beta.test", ClientRole.OWNER)
        pb = self._project(self.org_b)
        self.assertEqual(owner_a.get(f"{C}/projects/{pb['id']}/").status_code, 404)
        res = owner_a.post(f"{C}/auth/switch-organization/", {"organization_id": self.org_b.pk}, format="json")
        self.assertEqual(res.status_code, 400)
        b_member = ClientMembership.objects.get(organization=self.org_b)
        self.assertIn(owner_a.post(f"{C}/organization/members/{b_member.pk}/remove/").status_code, {403, 404})

    def test_member_sees_only_assigned_projects_and_no_invoices(self):
        self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        member = self._join(self.org_a, "m@abc.test")
        pa = self._project(self.org_a)
        self.assertEqual(member.get(f"{C}/projects/{pa['id']}/").status_code, 404)
        m = ClientMembership.objects.get(user__email="m@abc.test")
        self.staff.post(f"{A}/projects/{pa['id']}/members/", {"membership_ids": [m.pk]}, format="json")
        self.assertEqual(member.get(f"{C}/projects/{pa['id']}/").status_code, 200)
        self.assertEqual(member.get(f"{C}/invoices/").status_code, 403)

    def test_document_download_permissions(self):
        owner_a = self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        member = self._join(self.org_a, "m@abc.test")
        owner_b = self._join(self.org_b, "owner@beta.test", ClientRole.OWNER)
        res = self.staff.post(f"{A}/documents/", {
            "organization": self.org_a.pk, "title": "Finance", "visibility": "FINANCE", "category": "INVOICE",
            "file": SimpleUploadedFile("f.pdf", b"%PDF-1.4 x", content_type="application/pdf"),
        }, format="multipart")
        self.assertEqual(res.status_code, 201, res.content)
        doc = res.json()["id"]
        self.assertEqual(owner_a.get(f"{C}/documents/{doc}/download/").status_code, 200)
        self.assertEqual(member.get(f"{C}/documents/{doc}/download/").status_code, 404)
        self.assertEqual(owner_b.get(f"{C}/documents/{doc}/download/").status_code, 404)

    def test_disguised_executable_rejected(self):
        res = self.staff.post(f"{A}/documents/", {
            "organization": self.org_a.pk, "title": "x", "file": SimpleUploadedFile("x.pdf", b"MZ\x90\x00", content_type="application/pdf"),
        }, format="multipart")
        self.assertEqual(res.status_code, 400)

    def test_client_cannot_use_cms_or_staff_api(self):
        owner = self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        self.assertEqual(owner.get(f"{A}/organizations/").status_code, 403)
        self.assertEqual(owner.get("/api/v1/admin/pages/").status_code, 403)
        self.assertEqual(owner.get("/api/v1/auth/me/").status_code, 403)
        res = APIClient().post("/api/v1/auth/login/", {"email": "owner@abc.test", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_editor_cannot_manage_clients(self):
        c = APIClient()
        c.force_authenticate(self.editor)
        self.assertEqual(c.get(f"{A}/organizations/").status_code, 403)

    def test_suspension_blocks_access_and_login(self):
        owner = self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        self.staff.post(f"{A}/organizations/{self.org_a.pk}/suspend/")
        self.assertEqual(owner.get(f"{C}/dashboard/").status_code, 403)
        res = APIClient().post(f"{C}/auth/login/", {"email": "owner@abc.test", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, 403)

    # ---- approvals & billing --------------------------------------------
    def test_approval_recorded_once_and_role_checked(self):
        owner = self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        member = self._join(self.org_a, "m@abc.test")
        pa = self._project(self.org_a)
        m = ClientMembership.objects.get(user__email="m@abc.test")
        self.staff.post(f"{A}/projects/{pa['id']}/members/", {"membership_ids": [m.pk]}, format="json")
        ap = self.staff.post(f"{A}/approvals/", {"project": pa["id"], "title": "Design"}, format="json").json()
        self.assertEqual(member.post(f"{C}/approvals/{ap['id']}/respond/", {"decision": "approve"}, format="json").status_code, 403)
        self.assertEqual(owner.post(f"{C}/approvals/{ap['id']}/respond/", {"decision": "approve"}, format="json").status_code, 200)
        self.assertEqual(owner.post(f"{C}/approvals/{ap['id']}/respond/", {"decision": "reject", "comment": "x"}, format="json").status_code, 400)

    def test_invoice_money_is_exact_and_drafts_hidden(self):
        owner = self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        inv = self.staff.post(f"{A}/invoices/", {"organization": self.org_a.pk, "subtotal": "0.10", "tax_amount": "0.20", "currency": "usd"}, format="json").json()
        self.assertEqual(inv["total_amount"], "0.30")
        self.assertEqual(owner.get(f"{C}/invoices/{inv['id']}/").status_code, 404)
        self.staff.post(f"{A}/invoices/{inv['id']}/issue/")
        res = self.staff.post(f"{A}/invoices/{inv['id']}/payments/", {"amount": "1.00", "payment_date": str(timezone.localdate()), "payment_method": "CASH"}, format="json")
        self.assertEqual(res.status_code, 400)  # more than the balance
        self.staff.post(f"{A}/invoices/{inv['id']}/payments/", {"amount": "0.30", "payment_date": str(timezone.localdate()), "payment_method": "CASH"}, format="json")
        data = owner.get(f"{C}/invoices/{inv['id']}/").json()
        self.assertEqual(data["status"], "PAID")
        self.assertNotIn("internal_notes", data)

    def test_finance_contact_read_only_project_overview(self):
        self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        finance = self._join(self.org_a, "fin@abc.test", ClientRole.FINANCE)
        pa = self._project(self.org_a)
        internal = self._project(self.org_a, visible=False)
        pb = self._project(self.org_b)
        upd = self.staff.post(f"{A}/updates/", {"project": pa["id"], "title": "U", "message": "M"}, format="json").json()
        self.staff.post(f"{A}/updates/{upd['id']}/publish/")
        self.staff.post(f"{A}/approvals/", {"project": pa["id"], "title": "Design"}, format="json")
        fin_doc = self.staff.post(f"{A}/documents/", {
            "organization": self.org_a.pk, "project": pa["id"], "title": "Invoice PDF", "visibility": "FINANCE",
            "file": SimpleUploadedFile("i.pdf", b"%PDF-1.4 i", content_type="application/pdf"),
        }, format="multipart").json()
        proj_doc = self.staff.post(f"{A}/documents/", {
            "organization": self.org_a.pk, "project": pa["id"], "title": "Spec", "visibility": "PROJECT",
            "file": SimpleUploadedFile("s.pdf", b"%PDF-1.4 s", content_type="application/pdf"),
        }, format="multipart").json()

        ids = [p["id"] for p in finance.get(f"{C}/projects/").json()["results"]]
        self.assertEqual(ids, [pa["id"]])  # not internal, not another organization
        self.assertNotIn(internal["id"], ids)
        detail = finance.get(f"{C}/projects/{pa['id']}/").json()
        self.assertEqual(detail["access"], "overview")
        self.assertEqual(detail["updates"], [])
        self.assertEqual(detail["approvals"], [])
        self.assertEqual([d["id"] for d in detail["documents"]], [fin_doc["id"]])
        self.assertIn("invoices", detail)
        self.assertEqual(finance.get(f"{C}/projects/{pa['id']}/updates/").status_code, 403)
        self.assertEqual(finance.get(f"{C}/projects/{pb['id']}/").status_code, 404)
        self.assertEqual(finance.get(f"{C}/documents/{fin_doc['id']}/download/").status_code, 200)
        self.assertEqual(finance.get(f"{C}/documents/{proj_doc['id']}/download/").status_code, 404)
        self.assertEqual(finance.get(f"{C}/approvals/").json()["count"], 0)
        self.assertEqual(finance.get(f"{C}/invoices/").status_code, 200)
        self.assertEqual(len(finance.get(f"{C}/dashboard/").json()["projects"]["active"]), 1)
        # Read-only: the client API has no write route for projects; staff endpoints refuse clients.
        self.assertEqual(finance.patch(f"{C}/projects/{pa['id']}/", {"project_name": "x"}, format="json").status_code, 405)
        self.assertEqual(finance.post(f"{A}/milestones/", {"project": pa["id"], "title": "x"}, format="json").status_code, 403)

    def test_internal_ticket_notes_hidden_from_client(self):
        owner = self._join(self.org_a, "owner@abc.test", ClientRole.OWNER)
        t = owner.post(f"{C}/support/", {"subject": "Help", "description": "Something broke"}, format="json").json()
        self.staff.post(f"{A}/support/{t['id']}/reply/", {"message": "secret", "is_internal": True}, format="json")
        msgs = [m["message"] for m in owner.get(f"{C}/support/{t['id']}/").json()["messages"]]
        self.assertNotIn("secret", msgs)
