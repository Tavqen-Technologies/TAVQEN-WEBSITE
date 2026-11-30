"""Phase 2 Client Portal tests: dashboard, activity, ticket workflow, approval
rounds, invoice PDFs, reminders and organization isolation (IDOR)."""

from __future__ import annotations

import shutil
import tempfile
from datetime import timedelta
from decimal import Decimal
from io import StringIO

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User

from .models import (
    ClientApproval,
    ClientApprovalResponse,
    ClientDocument,
    ClientInvoice,
    ClientMembership,
    ClientNotification,
    ClientOrganization,
    ClientPayment,
    ClientProject,
    ClientProjectMember,
    ClientRole,
    ProjectMilestone,
    ProjectUpdate,
    SupportMessage,
    SupportTicket,
)

PASSWORD = "Str0ng-Passw0rd!x"
TMP_PRIVATE = tempfile.mkdtemp(prefix="tavqen-client-p2-")
A = "/api/v1/admin/clients"
C = "/api/v1/client"
PDF = b"%PDF-1.4 test document"


@override_settings(PRIVATE_MEDIA_ROOT=TMP_PRIVATE, EMAIL_ENABLED=False, CLIENT_DEFAULT_PAYMENT_INSTRUCTIONS="Bank transfer to ACME 123")
class Phase2Tests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_PRIVATE, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user("admin@tavqen.test", PASSWORD, role=Role.ADMIN, first_name="Asha", last_name="Admin")
        self.staff = APIClient()
        self.staff.force_authenticate(self.admin)
        self.org_a = self._org("ABC Technologies")
        self.org_b = self._org("Beta Corp")
        self.owner_a = self._member(self.org_a, "owner@a.test", ClientRole.OWNER)
        self.member_a = self._member(self.org_a, "member@a.test", ClientRole.MEMBER)
        self.finance_a = self._member(self.org_a, "finance@a.test", ClientRole.FINANCE)
        self.owner_b = self._member(self.org_b, "owner@b.test", ClientRole.OWNER)
        self.project_a = self._project(self.org_a, "Fleet app")
        self.project_b = self._project(self.org_b, "Beta site")
        ClientProjectMember.objects.create(project=self.project_a, membership=self.member_a)

    # ---- helpers -----------------------------------------------------------
    def _org(self, name):
        return ClientOrganization.objects.create(organization_name=name, primary_contact_name="X", primary_contact_email=f"x@{name[:3].lower()}.test",
                                                 organization_status=ClientOrganization.Status.ACTIVE)

    def _member(self, org, email, role):
        user = User.objects.create_user(email, PASSWORD, role=Role.CLIENT, first_name=email.split("@")[0].title())
        return ClientMembership.objects.create(organization=org, user=user, role=role)

    def _project(self, org, name, visible=True):
        return ClientProject.objects.create(organization=org, project_name=name, visibility="CLIENT" if visible else "INTERNAL", project_status="IN_PROGRESS")

    def _as(self, membership):
        c = APIClient()
        c.force_authenticate(membership.user)
        return c

    def _doc(self, org, visibility="ORGANIZATION", project=None, title="Spec"):
        res = self.staff.post(f"{A}/documents/", {
            "organization": org.pk, "title": title, "category": "PROJECT", "visibility": visibility,
            **({"project": project.pk} if project else {}), "file": SimpleUploadedFile("spec.pdf", PDF, content_type="application/pdf"),
        }, format="multipart")
        self.assertEqual(res.status_code, 201, res.content)
        return ClientDocument.objects.get(pk=res.json()["id"])

    def _invoice(self, org, *, due_days=-5, subtotal="1000.00", issue=True, project=None):
        res = self.staff.post(f"{A}/invoices/", {
            "organization": org.pk, "subtotal": subtotal, "tax_amount": "180.00", "currency": "INR",
            "issue_date": str(timezone.localdate() - timedelta(days=30)), "due_date": str(timezone.localdate() + timedelta(days=due_days)),
            "internal_notes": "SECRET-MARGIN", **({"project": project.pk} if project else {}),
        }, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        inv = ClientInvoice.objects.get(pk=res.json()["id"])
        if issue:
            self.assertEqual(self.staff.post(f"{A}/invoices/{inv.pk}/issue/").status_code, 200)
            inv.refresh_from_db()
        return inv

    # ---- isolation ------------------------------------------------------------
    def test_cross_organization_idor_on_every_new_endpoint(self):
        doc = self._doc(self.org_a)
        inv = self._invoice(self.org_a)
        ticket = SupportTicket.objects.create(organization=self.org_a, subject="A", description="A", created_by=self.owner_a.user)
        approval = ClientApproval.objects.create(organization=self.org_a, project=self.project_a, title="Logo", requested_by=self.admin)
        b = self._as(self.owner_b)
        for url in [
            f"{C}/projects/{self.project_a.pk}/", f"{C}/documents/{doc.pk}/download/", f"{C}/invoices/{inv.pk}/", f"{C}/invoices/{inv.pk}/pdf/",
            f"{C}/support/{ticket.pk}/", f"{C}/approvals/{approval.pk}/", f"{C}/activity/?project={self.project_a.pk}",
        ]:
            self.assertEqual(b.get(url).status_code, 404, url)
        for url, body in [(f"{C}/support/{ticket.pk}/reopen/", {"message": "please reopen"}), (f"{C}/approvals/{approval.pk}/respond/", {"decision": "approve"})]:
            self.assertEqual(b.post(url, body, format="json").status_code, 404, url)
        feed = b.get(f"{C}/activity/").json()["results"]
        self.assertFalse(any(i["project"] and i["project"]["id"] == self.project_a.pk for i in feed))
        dash = b.get(f"{C}/dashboard/").json()
        self.assertEqual(dash["summary"]["active_projects"], 1)
        self.assertNotIn("Fleet app", str(dash))

    # ---- activity --------------------------------------------------------------
    def test_activity_contains_business_events_but_nothing_internal(self):
        ProjectUpdate.objects.create(project=self.project_a, title="Public update", message="m", visibility="CLIENT", published_at=timezone.now(), created_by=self.admin)
        ProjectUpdate.objects.create(project=self.project_a, title="INTERNAL draft", message="m", visibility="INTERNAL", created_by=self.admin)
        ProjectMilestone.objects.create(project=self.project_a, title="Design done", status="COMPLETED", completed_at=timezone.now())
        self._doc(self.org_a, visibility="STAFF", title="Staff secret")
        self._doc(self.org_a, title="Shared spec")
        internal = self._project(self.org_a, "Hidden project", visible=False)
        ProjectUpdate.objects.create(project=internal, title="Hidden project update", message="m", visibility="CLIENT", published_at=timezone.now())
        t = SupportTicket.objects.create(organization=self.org_a, subject="Help", description="x", created_by=self.owner_a.user)
        SupportMessage.objects.create(ticket=t, sender=self.admin, from_staff=True, message="Public reply")
        SupportMessage.objects.create(ticket=t, sender=self.admin, from_staff=True, is_internal=True, message="note")
        self._invoice(self.org_a)
        self._invoice(self.org_a, issue=False)  # draft

        owner = self._as(self.owner_a).get(f"{C}/activity/").json()["results"]
        text = str(owner)
        for expected in ["Public update", "Design done", "Shared spec", "Help", "invoice_issued"]:
            self.assertIn(expected, text)
        for hidden in ["INTERNAL draft", "Staff secret", "Hidden project", "note", "Asha Admin"]:
            self.assertNotIn(hidden, text)
        self.assertEqual(sum(1 for i in owner if i["kind"] == "support_reply"), 1)
        self.assertEqual(sum(1 for i in owner if i["kind"] == "invoice_issued"), 1)  # draft excluded

        member = str(self._as(self.member_a).get(f"{C}/activity/").json()["results"])
        self.assertNotIn("invoice_issued", member)   # no invoice capability
        self.assertNotIn("support_reply", member)    # not their ticket

    # ---- dashboard -------------------------------------------------------------
    def test_dashboard_summary_and_action_required_respect_capabilities(self):
        inv = self._invoice(self.org_a, due_days=-3)
        ClientPayment.objects.create(invoice=inv, amount=Decimal("180.00"), payment_date=timezone.localdate())
        ClientApproval.objects.create(organization=self.org_a, project=self.project_a, title="Approve logo", requested_by=self.admin,
                                      due_date=timezone.localdate() - timedelta(days=1))
        SupportTicket.objects.create(organization=self.org_a, subject="Need info", description="x", created_by=self.owner_a.user, status="WAITING_FOR_CLIENT")
        ProjectMilestone.objects.create(project=self.project_a, title="M1", status="COMPLETED", completed_at=timezone.now())
        ProjectMilestone.objects.create(project=self.project_a, title="M2", status="IN_PROGRESS", due_date=timezone.localdate() - timedelta(days=2))

        d = self._as(self.owner_a).get(f"{C}/dashboard/").json()
        self.assertEqual(d["summary"]["active_projects"], 1)
        self.assertEqual(d["summary"]["pending_approvals"], 1)
        self.assertEqual(d["summary"]["outstanding_by_currency"], {"INR": "1000.00"})
        kinds = [a["kind"] for a in d["action_required"]]
        self.assertEqual(set(kinds), {"approval", "support_reply", "invoice"})
        self.assertTrue(d["action_required"][0]["overdue"])
        project = d["projects"]["active"][0]
        self.assertEqual((project["progress"], project["milestones_overdue"]), (50, 1))

        m = self._as(self.member_a).get(f"{C}/dashboard/").json()
        self.assertNotIn("outstanding_by_currency", m["summary"])
        self.assertNotIn("invoice", [a["kind"] for a in m["action_required"]])
        self.assertNotIn("approval", [a["kind"] for a in m["action_required"]])  # cannot respond

    def test_client_contact_shows_name_only(self):
        res = self.staff.patch(f"{A}/projects/{self.project_a.pk}/", {"client_contact": self.admin.pk}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        data = self._as(self.owner_a).get(f"{C}/projects/{self.project_a.pk}/").json()
        self.assertEqual(data["client_contact"], {"name": "Asha Admin"})
        self.assertNotIn("admin@tavqen.test", str(data))
        client = self._as(self.owner_a).get(f"{C}/projects/").json()["results"][0]
        self.assertNotIn("assigned_staff", client)

    # ---- support ---------------------------------------------------------------
    def test_ticket_status_transitions_validated_and_reopen_window(self):
        owner = self._as(self.owner_a)
        tid = owner.post(f"{C}/support/", {"subject": "Bug", "description": "It broke"}, format="json").json()["id"]
        self.assertEqual(self.staff.patch(f"{A}/support/{tid}/", {"status": "RESOLVED"}, format="json").status_code, 200)
        self.assertEqual(self.staff.patch(f"{A}/support/{tid}/", {"status": "CLOSED"}, format="json").status_code, 200)
        bad = self.staff.patch(f"{A}/support/{tid}/", {"status": "WAITING_FOR_CLIENT"}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(self.staff.post(f"{A}/support/{tid}/reply/", {"message": "x", "status": "RESOLVED"}, format="json").status_code, 400)
        # Client: closed ticket cannot be replied to or closed again, but can be reopened with a reason.
        self.assertEqual(owner.post(f"{C}/support/{tid}/reply/", {"message": "hi"}, format="json").status_code, 400)
        self.assertEqual(owner.post(f"{C}/support/{tid}/close/").status_code, 400)
        self.assertEqual(owner.post(f"{C}/support/{tid}/reopen/", {"message": ""}, format="json").status_code, 400)
        res = owner.post(f"{C}/support/{tid}/reopen/", {"message": "Still broken"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual((res.json()["status"], res.json()["closed_at"]), ("WAITING_FOR_TAVQEN", None))
        # Outside the window it is refused.
        owner.post(f"{C}/support/{tid}/close/")
        SupportTicket.objects.filter(pk=tid).update(closed_at=timezone.now() - timedelta(days=31))
        self.assertEqual(owner.post(f"{C}/support/{tid}/reopen/", {"message": "again please"}, format="json").status_code, 400)

    def test_member_cannot_reopen_someone_elses_ticket(self):
        t = SupportTicket.objects.create(organization=self.org_a, project=self.project_a, subject="Owner's", description="x",
                                         created_by=self.owner_a.user, status="RESOLVED", closed_at=timezone.now())
        # Members only see their own tickets, so it is simply not found.
        self.assertEqual(self._as(self.member_a).post(f"{C}/support/{t.pk}/reopen/", {"message": "reopen it"}, format="json").status_code, 404)

    def test_change_request_requires_submit_tickets(self):
        self.member_a.permission_overrides = {"submit_tickets": False}
        self.member_a.save()
        res = self._as(self.member_a).post(f"{C}/organization/change-request/", {"message": "Please update our address."}, format="json")
        self.assertEqual(res.status_code, 403)

    # ---- approvals -------------------------------------------------------------
    def test_approval_rounds_keep_full_history_with_document_versions(self):
        doc = self._doc(self.org_a, project=self.project_a, visibility="PROJECT")
        res = self.staff.post(f"{A}/approvals/", {"project": self.project_a.pk, "title": "Homepage", "document": doc.pk}, format="json")
        aid = res.json()["id"]
        owner = self._as(self.owner_a)
        self.assertEqual(owner.post(f"{C}/approvals/{aid}/respond/", {"decision": "reject", "comment": "Bigger logo"}, format="json").status_code, 200)
        self.assertEqual(owner.post(f"{C}/approvals/{aid}/respond/", {"decision": "approve"}, format="json").status_code, 400)
        # Pending-only cancel / resubmit only after changes requested.
        v2 = self.staff.post(f"{A}/documents/{doc.pk}/new-version/", {"file": SimpleUploadedFile("v2.pdf", PDF, content_type="application/pdf")}, format="multipart").json()
        self.assertEqual(v2["version_number"], 2)
        res = self.staff.post(f"{A}/approvals/{aid}/resubmit/", {"message": "Logo enlarged", "document": v2["id"]}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual((res.json()["status"], res.json()["round"]), ("PENDING", 2))
        self.assertEqual(self.staff.post(f"{A}/approvals/{aid}/resubmit/", {}, format="json").status_code, 400)
        self.assertEqual(owner.post(f"{C}/approvals/{aid}/respond/", {"decision": "approve", "comment": "Great"}, format="json").status_code, 200)

        data = owner.get(f"{C}/approvals/{aid}/").json()
        self.assertEqual([(h["round"], h["decision"], h["document_version"]) for h in data["history"]], [(1, "REJECTED", 1), (2, "APPROVED", 2)])
        self.assertEqual(data["history"][0]["comment"], "Bigger logo")
        self.assertEqual(ClientApprovalResponse.objects.filter(approval_id=aid).count(), 2)
        staff_view = self.staff.get(f"{A}/approvals/{aid}/").json()
        self.assertEqual(len(staff_view["history"]), 2)

    def test_documents_in_approval_history_cannot_be_deleted(self):
        doc = self._doc(self.org_a)
        ClientApproval.objects.create(organization=self.org_a, project=self.project_a, title="X", document=doc)
        self.assertEqual(self.staff.delete(f"{A}/documents/{doc.pk}/").status_code, 400)
        self.assertTrue(ClientDocument.objects.filter(pk=doc.pk).exists())

    def test_approval_with_document_from_other_project_rejected(self):
        other = self._project(self.org_a, "Other")
        doc = self._doc(self.org_a, project=other, visibility="PROJECT")
        res = self.staff.post(f"{A}/approvals/", {"project": self.project_a.pk, "title": "X", "document": doc.pk}, format="json")
        self.assertEqual(res.status_code, 400)

    # ---- updates with documents --------------------------------------------------
    def test_update_documents_respect_document_permissions(self):
        shared = self._doc(self.org_a, title="Shared wireframes")
        owners = self._doc(self.org_a, visibility="OWNERS", title="Owners contract")
        foreign = self._doc(self.org_b, title="Foreign")
        bad = self.staff.post(f"{A}/updates/", {"project": self.project_a.pk, "title": "U", "message": "m", "documents": [foreign.pk]}, format="json")
        self.assertEqual(bad.status_code, 400)
        res = self.staff.post(f"{A}/updates/", {"project": self.project_a.pk, "title": "U", "message": "m", "documents": [shared.pk, owners.pk]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.staff.post(f"{A}/updates/{res.json()['id']}/publish/")
        member_docs = [d["title"] for d in self._as(self.member_a).get(f"{C}/projects/{self.project_a.pk}/").json()["updates"][0]["documents"]]
        owner_docs = [d["title"] for d in self._as(self.owner_a).get(f"{C}/projects/{self.project_a.pk}/").json()["updates"][0]["documents"]]
        self.assertEqual(member_docs, ["Shared wireframes"])
        self.assertEqual(sorted(owner_docs), ["Owners contract", "Shared wireframes"])

    # ---- invoices ----------------------------------------------------------------
    def test_invoice_pdf_access_and_content(self):
        inv = self._invoice(self.org_a, project=self.project_a)
        self.assertEqual(inv.payment_instructions, "Bank transfer to ACME 123")
        owner = self._as(self.owner_a)
        res = owner.get(f"{C}/invoices/{inv.pk}/pdf/")
        self.assertEqual(res.status_code, 200)
        body = b"".join(res.streaming_content) if res.streaming else res.content
        self.assertTrue(body.startswith(b"%PDF"))
        self.assertNotIn(b"SECRET-MARGIN", body)
        self.assertEqual(res["Cache-Control"], "private, no-store")
        self.assertEqual(self._as(self.finance_a).get(f"{C}/invoices/{inv.pk}/pdf/").status_code, 200)
        self.assertEqual(self._as(self.member_a).get(f"{C}/invoices/{inv.pk}/pdf/").status_code, 403)
        draft = self._invoice(self.org_a, issue=False)
        self.assertEqual(owner.get(f"{C}/invoices/{draft.pk}/pdf/").status_code, 404)
        detail = owner.get(f"{C}/invoices/{inv.pk}/").json()
        self.assertNotIn("internal_notes", detail)
        self.assertEqual(detail["payment_instructions"], "Bank transfer to ACME 123")
        self.assertEqual(detail["days_overdue"], 5)
        self.assertEqual(self.staff.get(f"{A}/invoices/{inv.pk}/pdf/").status_code, 200)

    def test_invoice_totals_never_taken_from_client_input(self):
        res = self.staff.post(f"{A}/invoices/", {"organization": self.org_a.pk, "subtotal": "100.10", "tax_amount": "18.02",
                                                 "total_amount": "1.00", "currency": "INR"}, format="json")
        self.assertEqual(res.json()["total_amount"], "118.12")

    # ---- reminders ------------------------------------------------------------------
    def test_reminders_are_sent_once_and_only_to_permitted_members(self):
        inv = self._invoice(self.org_a, due_days=2)
        self._invoice(self.org_b, due_days=40)
        ClientApproval.objects.create(organization=self.org_a, project=self.project_a, title="Logo", due_date=timezone.localdate() + timedelta(days=1))
        call_command("client_portal_reminders", stdout=StringIO())
        call_command("client_portal_reminders", stdout=StringIO())
        due = ClientNotification.objects.filter(kind="invoice_due")
        self.assertEqual(set(due.values_list("user__email", flat=True)), {"owner@a.test", "finance@a.test"})
        self.assertEqual(due.count(), 2)
        self.assertIn(f"/client/invoices/{inv.pk}", due.first().link)
        self.assertEqual(set(ClientNotification.objects.filter(kind="approval_due").values_list("user__email", flat=True)), {"owner@a.test"})
        self.assertEqual(inv.status, ClientInvoice.Status.ISSUED)  # never changed automatically

    # ---- staff permissions ---------------------------------------------------------------
    def test_support_team_cannot_touch_unassigned_project_approvals(self):
        support = User.objects.create_user("support@tavqen.test", PASSWORD, role=Role.SUPPORT_TEAM)
        s = APIClient()
        s.force_authenticate(support)
        approval = ClientApproval.objects.create(organization=self.org_a, project=self.project_a, title="X", status="REJECTED")
        self.assertEqual(s.post(f"{A}/approvals/{approval.pk}/resubmit/", {}, format="json").status_code, 403)
        self.assertEqual(s.get(f"{A}/approvals/{approval.pk}/").status_code, 404)
        self.project_a.assigned_staff.add(support)
        self.assertEqual(s.get(f"{A}/approvals/{approval.pk}/").status_code, 200)
        self.assertEqual(s.get(f"{A}/invoices/").status_code, 403)
