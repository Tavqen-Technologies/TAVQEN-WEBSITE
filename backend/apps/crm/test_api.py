"""CRM staff API tests: permissions, lead CRUD, workflow, assignment, activities,
archive, follow-ups (timezone buckets, reminders), search/filters, overview and
the Client Portal association boundary."""

from __future__ import annotations

import io
from datetime import datetime, timedelta, timezone as dt_tz
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.audit.models import AuditLog
from apps.client_portal.models import ClientInvitation, ClientMembership, ClientOrganization, ClientProject

from .models import FollowUp, Lead, LeadActivity, LeadAssignment, LeadSource, LeadStatus, LeadStatusChange

PASSWORD = "Str0ng-Test-Passw0rd!"
EMAIL_ON = dict(EMAIL_ENABLED=True, EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", NOTIFY_EMAILS=["team@example.com"])
FIXED_NOW = datetime(2026, 6, 15, 6, 0, tzinfo=dt_tz.utc)  # 11:30 in Asia/Kolkata


class CrmApiBase(TestCase):
    def setUp(self):
        cache.clear()
        self.superadmin = User.objects.create_superuser("super@example.com", PASSWORD)
        self.admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN, first_name="Ann", last_name="Admin")
        self.admin2 = User.objects.create_user("admin2@example.com", PASSWORD, role=Role.ADMIN, first_name="Bob", last_name="Builder")
        self.editor = User.objects.create_user("editor@example.com", PASSWORD, role=Role.EDITOR)
        self.client_user = User.objects.create_user("client@example.com", PASSWORD, role=Role.CLIENT)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def lead(self, **kw) -> Lead:
        data = {"contact_name": "Ada Lovelace", "email": "ada@engines.test", "source": LeadSource.REFERRAL}
        data.update(kw)
        return Lead.objects.create(**data)

    def create(self, **kw):
        data = {"contact_name": "Grace Hopper", "email": "grace@navy.test", "source": "REFERRAL", "company_name": "Navy Labs"}
        data.update(kw)
        return self.api.post("/api/v1/admin/crm/leads/", data, format="json")


class PermissionTests(CrmApiBase):
    def test_non_admin_roles_are_refused_everywhere(self):
        lead = self.lead()
        fu = FollowUp.objects.create(lead=lead, due_at=timezone.now() + timedelta(days=1), description="Call")
        urls = [
            ("get", "/api/v1/admin/crm/overview/"), ("get", "/api/v1/admin/crm/options/"), ("get", "/api/v1/admin/crm/leads/"),
            ("get", f"/api/v1/admin/crm/leads/{lead.pk}/"), ("get", f"/api/v1/admin/crm/leads/{lead.pk}/activities/"),
            ("get", "/api/v1/admin/crm/follow-ups/"), ("post", "/api/v1/admin/crm/leads/"),
            ("post", f"/api/v1/admin/crm/leads/{lead.pk}/transition/"), ("post", f"/api/v1/admin/crm/leads/{lead.pk}/assign/"),
            ("post", f"/api/v1/admin/crm/follow-ups/{fu.pk}/complete/"), ("patch", f"/api/v1/admin/crm/leads/{lead.pk}/"),
        ]
        c = APIClient()
        for user in (None, self.editor, self.client_user):
            c.force_authenticate(user)
            for method, url in urls:
                self.assertEqual(getattr(c, method)(url, {}, format="json").status_code, 403, (user, method, url))
        lead.refresh_from_db()
        self.assertEqual(lead.status, LeadStatus.NEW)

    def test_admin_and_superadmin_allowed_and_me_flag(self):
        for user in (self.admin, self.superadmin):
            self.api.force_authenticate(user)
            self.assertEqual(self.api.get("/api/v1/admin/crm/leads/").status_code, 200)
        c = APIClient()
        c.force_authenticate(self.editor)
        self.assertFalse(c.get("/api/v1/auth/me/").json()["permissions"]["crm"])
        self.assertTrue(self.api.get("/api/v1/auth/me/").json()["permissions"]["crm"])

    def test_no_hard_delete(self):
        lead = self.lead()
        self.assertEqual(self.api.delete(f"/api/v1/admin/crm/leads/{lead.pk}/").status_code, 405)
        self.assertTrue(Lead.objects.filter(pk=lead.pk).exists())


class LeadCrudTests(CrmApiBase):
    def test_create_manual_lead(self):
        res = self.create(assigned_to=self.admin2.pk, initial_note="Met at the expo.", priority="HIGH")
        self.assertEqual(res.status_code, 201, res.content)
        body = res.json()
        lead = Lead.objects.get(pk=body["id"])
        self.assertEqual(body["lead_number"], f"LEAD-{lead.pk:05d}")
        self.assertEqual((lead.status, lead.source, lead.priority, lead.created_by), (LeadStatus.NEW, "REFERRAL", "HIGH", self.admin))
        self.assertEqual(lead.assigned_to, self.admin2)
        self.assertEqual(body["assigned_to"]["email"], "admin2@example.com")
        self.assertEqual(lead.status_changes.get().changed_by, self.admin)
        self.assertEqual(lead.assignments.get().to_user, self.admin2)
        self.assertTrue(lead.activities.filter(kind="NOTE", body="Met at the expo.").exists())
        self.assertTrue(AuditLog.objects.filter(resource="crm-lead", object_id=str(lead.pk), changes__event="created_manually").exists())
        self.assertIsNone(body["inquiry"])

    def test_create_validation(self):
        self.assertEqual(self.create(source="WEBSITE_CONTACT_FORM").status_code, 400)
        self.assertEqual(self.create(source="").status_code, 400)
        self.assertEqual(self.create(source="GUESS").status_code, 400)
        self.assertEqual(self.create(email="not-an-email").status_code, 400)
        self.assertEqual(self.create(phone="call me").status_code, 400)
        self.assertEqual(self.create(assigned_to=self.editor.pk).status_code, 400)
        self.assertEqual(self.create(assigned_to=self.client_user.pk).status_code, 400)
        self.assertFalse(Lead.objects.exists())

    def test_edit_details_cannot_bypass_workflow(self):
        lead = self.lead()
        res = self.api.patch(f"/api/v1/admin/crm/leads/{lead.pk}/", {
            "company_name": "Analytical Engines", "status": "WON", "assigned_to": self.admin2.pk, "lead_number": "LEAD-99999", "organization": 1,
        }, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        lead.refresh_from_db()
        self.assertEqual(lead.company_name, "Analytical Engines")
        self.assertEqual((lead.status, lead.assigned_to, lead.organization), (LeadStatus.NEW, None, None))
        self.assertEqual(lead.lead_number, f"LEAD-{lead.pk:05d}")
        self.assertTrue(lead.activities.filter(kind="SYSTEM", summary__startswith="Lead details updated").exists())

    def test_source_of_inquiry_lead_is_fixed(self):
        from apps.inquiries.models import ProjectInquiry

        inq = ProjectInquiry.objects.create(name="Web Visitor", email="v@example.com", description="x" * 30)
        lead = self.lead(inquiry=inq, source=LeadSource.WEBSITE_CONTACT_FORM)
        self.assertEqual(self.api.patch(f"/api/v1/admin/crm/leads/{lead.pk}/", {"source": "REFERRAL"}, format="json").status_code, 400)
        detail = self.api.get(f"/api/v1/admin/crm/leads/{lead.pk}/").json()
        self.assertEqual(detail["inquiry"]["reference"], f"INQ-{inq.pk:05d}")


class WorkflowTests(CrmApiBase):
    def move(self, lead, to, reason=""):
        return self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/transition/", {"to_status": to, "reason": reason}, format="json")

    def test_valid_path_and_history(self):
        lead = self.lead()
        for to in ["CONTACTED", "QUALIFIED", "PROPOSAL_PREP", "PROPOSAL_SENT", "NEGOTIATION"]:
            self.assertEqual(self.move(lead, to).status_code, 200, to)
        res = self.move(lead, "WON", "Signed SOW")
        self.assertEqual(res.status_code, 200)
        lead.refresh_from_db()
        self.assertEqual(lead.status, "WON")
        self.assertIsNotNone(lead.won_at)
        self.assertEqual(lead.outcome_reason, "Signed SOW")
        changes = list(lead.status_changes.values_list("from_status", "to_status", "changed_by"))
        self.assertEqual(len(changes), 6)
        self.assertTrue(all(c[2] == self.admin.pk for c in changes))
        self.assertEqual(LeadActivity.objects.filter(lead=lead, kind="SYSTEM", summary__startswith="Status changed").count(), 6)
        self.assertEqual(AuditLog.objects.filter(resource="crm-lead", changes__event="status_changed").count(), 6)
        history = self.api.get(f"/api/v1/admin/crm/leads/{lead.pk}/status-history/").json()
        self.assertEqual(history[0]["to_status"], "WON")

    def test_invalid_transitions_rejected(self):
        lead = self.lead()
        for to in ["WON", "NEGOTIATION", "PROPOSAL_SENT", "NEW", "BOGUS"]:
            self.assertEqual(self.move(lead, to).status_code, 400, to)
        lead.refresh_from_db()
        self.assertEqual(lead.status, "NEW")
        self.assertEqual(lead.status_changes.count(), 0)
        allowed = [t["value"] for t in self.api.get(f"/api/v1/admin/crm/leads/{lead.pk}/").json()["allowed_transitions"]]
        self.assertEqual(allowed, ["CONTACTED", "QUALIFIED", "LOST"])

    def test_reopen_requires_reason(self):
        lead = self.lead()
        self.assertEqual(self.move(lead, "LOST", "Budget").status_code, 200)
        self.assertEqual(self.move(lead, "QUALIFIED").status_code, 400)
        self.assertEqual(self.move(lead, "QUALIFIED", "Budget approved after all").status_code, 200)
        lead.refresh_from_db()
        self.assertEqual(lead.status, "QUALIFIED")
        self.assertIsNone(lead.lost_at)
        self.assertEqual(lead.outcome_reason, "")
        self.assertEqual(lead.status_changes.filter(to_status="LOST").get().reason, "Budget")  # history kept
        self.assertTrue(AuditLog.objects.filter(changes__event="reopened").exists())


class AssignmentAndActivityTests(CrmApiBase):
    def assign(self, lead, user_id, note=""):
        return self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/assign/", {"assigned_to": user_id, "note": note}, format="json")

    @override_settings(**EMAIL_ON)
    def test_assign_reassign_unassign_with_history_and_email(self):
        lead = self.lead()
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.assign(lead, self.admin2.pk, "Your territory").status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["admin2@example.com"])
        self.assertIn(f"/admin/crm/leads/{lead.pk}", mail.outbox[0].body)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.assign(lead, self.admin.pk).status_code, 200)  # self-assignment: no email
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(self.assign(lead, self.admin.pk).status_code, 400)  # already assigned
        self.assertEqual(self.assign(lead, None).status_code, 200)
        history = self.api.get(f"/api/v1/admin/crm/leads/{lead.pk}/assignments/").json()
        self.assertEqual([(h["from_user"] and h["from_user"]["email"], h["to_user"] and h["to_user"]["email"]) for h in history], [
            ("admin@example.com", None), ("admin2@example.com", "admin@example.com"), (None, "admin2@example.com"),
        ])
        self.assertEqual(LeadAssignment.objects.filter(lead=lead).count(), 3)
        self.assertTrue(lead.activities.filter(summary__startswith="Reassigned from Bob Builder to Ann Admin").exists())

    def test_cannot_assign_non_staff(self):
        lead = self.lead()
        inactive = User.objects.create_user("gone@example.com", PASSWORD, role=Role.ADMIN, is_active=False)
        for uid in (self.editor.pk, self.client_user.pk, inactive.pk, 999999):
            self.assertEqual(self.assign(lead, uid).status_code, 400, uid)
        self.assertEqual(self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/assign/", {}, format="json").status_code, 400)

    def test_activities(self):
        lead = self.lead()
        url = f"/api/v1/admin/crm/leads/{lead.pk}/activities/"
        self.assertEqual(self.api.post(url, {"kind": "NOTE", "summary": "Prefers WhatsApp"}, format="json").status_code, 201)
        when = timezone.now() - timedelta(hours=2)
        self.assertEqual(self.api.post(url, {"kind": "CALL", "summary": "Discovery call", "body": "30 min", "occurred_at": when.isoformat()}, format="json").status_code, 201)
        self.assertEqual(self.api.post(url, {"kind": "SYSTEM", "summary": "fake"}, format="json").status_code, 400)
        future = (timezone.now() + timedelta(days=1)).isoformat()
        self.assertEqual(self.api.post(url, {"kind": "MEETING", "summary": "Planned", "occurred_at": future}, format="json").status_code, 400)
        lead.refresh_from_db()
        self.assertEqual(lead.last_contacted_at, when)
        self.assertIsNotNone(lead.last_activity_at)
        rows = self.api.get(url).json()["results"]
        self.assertEqual([r["kind"] for r in rows], ["NOTE", "CALL"])
        self.assertEqual(rows[0]["created_by"]["email"], "admin@example.com")


class ArchiveTests(CrmApiBase):
    def test_archive_and_restore(self):
        lead = self.lead()
        self.assertEqual(self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/archive/", {"reason": "Duplicate"}, format="json").status_code, 200)
        self.assertEqual(self.api.get("/api/v1/admin/crm/leads/").json()["count"], 0)
        self.assertEqual(self.api.get("/api/v1/admin/crm/leads/", {"archived": "true"}).json()["count"], 1)
        self.assertEqual(self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/transition/", {"to_status": "CONTACTED"}, format="json").status_code, 400)
        self.assertEqual(self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/archive/").status_code, 400)
        self.assertEqual(self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/unarchive/").status_code, 200)
        self.assertEqual(self.api.get("/api/v1/admin/crm/leads/").json()["count"], 1)
        self.assertTrue(AuditLog.objects.filter(action="archive", resource="crm-lead").exists())


@mock.patch("django.utils.timezone.now", return_value=FIXED_NOW)
class FollowUpTests(CrmApiBase):
    def make(self, lead, delta, **kw):
        return FollowUp.objects.create(lead=lead, due_at=FIXED_NOW + delta, description=kw.pop("description", "Call back"), **kw)

    def test_create_edit_complete_cancel(self, _now):
        lead = self.lead()
        due = (FIXED_NOW + timedelta(days=2)).isoformat()
        res = self.api.post("/api/v1/admin/crm/follow-ups/", {"lead": lead.pk, "due_at": due, "description": "Send portfolio", "assigned_to": self.admin2.pk}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        fid = res.json()["id"]
        self.assertEqual(res.json()["bucket"], "upcoming")
        lead.refresh_from_db()
        self.assertEqual(lead.next_follow_up_at, FIXED_NOW + timedelta(days=2))
        past = (FIXED_NOW - timedelta(days=1)).isoformat()
        self.assertEqual(self.api.post("/api/v1/admin/crm/follow-ups/", {"lead": lead.pk, "due_at": past, "description": "x"}, format="json").status_code, 400)
        self.assertEqual(self.api.post("/api/v1/admin/crm/follow-ups/", {"lead": lead.pk, "due_at": due, "description": "x", "assigned_to": self.editor.pk}, format="json").status_code, 400)

        FollowUp.objects.filter(pk=fid).update(reminder_sent_at=FIXED_NOW)
        new_due = (FIXED_NOW + timedelta(days=3)).isoformat()
        res = self.api.patch(f"/api/v1/admin/crm/follow-ups/{fid}/", {"due_at": new_due, "lead": 99999}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        fu = FollowUp.objects.get(pk=fid)
        self.assertIsNone(fu.reminder_sent_at)  # rescheduled -> will remind again
        self.assertEqual(fu.lead, lead)

        self.assertEqual(self.api.post(f"/api/v1/admin/crm/follow-ups/{fid}/complete/", {"outcome": "Sent"}, format="json").status_code, 200)
        self.assertEqual(self.api.post(f"/api/v1/admin/crm/follow-ups/{fid}/complete/").status_code, 400)
        self.assertEqual(self.api.patch(f"/api/v1/admin/crm/follow-ups/{fid}/", {"description": "late edit"}, format="json").status_code, 400)
        fu.refresh_from_db()
        self.assertEqual((fu.status, fu.completed_by, fu.outcome), ("COMPLETED", self.admin, "Sent"))
        lead.refresh_from_db()
        self.assertIsNone(lead.next_follow_up_at)

        other = self.make(lead, timedelta(days=5))
        self.assertEqual(self.api.post(f"/api/v1/admin/crm/follow-ups/{other.pk}/cancel/", {"reason": "Client asked to wait"}, format="json").status_code, 200)
        other.refresh_from_db()
        self.assertEqual(other.status, "CANCELLED")
        self.assertTrue(lead.activities.filter(summary="Follow-up cancelled").exists())
        self.assertTrue(AuditLog.objects.filter(resource="crm-followup", changes__event="completed").exists())

    def test_buckets_use_business_timezone(self, _now):
        lead = self.lead()
        overdue = self.make(lead, -timedelta(hours=1))
        today = self.make(lead, timedelta(hours=2))  # 13:30 IST the same day
        late_today = self.make(lead, timedelta(hours=12))  # 23:30 IST - still today in Kolkata
        tomorrow = self.make(lead, timedelta(hours=13))  # 00:30 IST next day (still 19:00 UTC "today")
        done = self.make(lead, -timedelta(hours=3), status="COMPLETED")

        def ids(bucket):
            return {r["id"] for r in self.api.get("/api/v1/admin/crm/follow-ups/", {"bucket": bucket}).json()["results"]}

        self.assertEqual(ids("overdue"), {overdue.pk})
        self.assertEqual(ids("today"), {today.pk, late_today.pk})
        self.assertEqual(ids("upcoming"), {tomorrow.pk})
        self.assertNotIn(done.pk, ids("pending"))
        ov = self.api.get("/api/v1/admin/crm/overview/").json()
        self.assertEqual(ov["follow_ups"], {"overdue": 1, "today": 2, "upcoming": 1})
        self.assertEqual(self.api.get("/api/v1/admin/crm/leads/", {"follow_up": "overdue"}).json()["count"], 1)

    def test_reminders_without_email_do_nothing(self, _now):
        self.make(self.lead(), -timedelta(minutes=5))
        out = io.StringIO()
        call_command("send_followup_reminders", stdout=out)
        self.assertIn("Email is not configured", out.getvalue())
        self.assertFalse(FollowUp.objects.filter(reminder_sent_at__isnull=False).exists())

    @override_settings(**EMAIL_ON)
    def test_reminders_sent_once(self, _now):
        lead = self.lead(assigned_to=self.admin2)
        self.make(lead, -timedelta(minutes=5))
        self.make(lead, timedelta(days=1))  # not due yet
        call_command("send_followup_reminders", stdout=io.StringIO())
        call_command("send_followup_reminders", stdout=io.StringIO())
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["admin2@example.com"])


class SearchFilterTests(CrmApiBase):
    def setUp(self):
        super().setUp()
        self.a = self.lead(contact_name="Alice Able", email="alice@acme.test", phone="+91 98765 43210", company_name="Acme Corp",
                           priority="URGENT", assigned_to=self.admin, source=LeadSource.REFERRAL)
        self.b = self.lead(contact_name="Bruno Baker", email="bruno@bakery.test", company_name="Bakery", priority="LOW",
                           status=LeadStatus.QUALIFIED, source=LeadSource.DIRECT_CONTACT, assigned_to=self.admin2)
        self.c = self.lead(contact_name="Chen Cole", email="chen@cole.test", source=LeadSource.MANUAL, status=LeadStatus.LOST)
        Lead.objects.filter(pk=self.c.pk).update(created_at=timezone.now() - timedelta(days=40))

    def ids(self, **params):
        res = self.api.get("/api/v1/admin/crm/leads/", params)
        self.assertEqual(res.status_code, 200, res.content)
        return [r["id"] for r in res.json()["results"]]

    def test_search(self):
        self.assertEqual(self.ids(search="alice"), [self.a.pk])
        self.assertEqual(self.ids(search="bakery.test"), [self.b.pk])
        self.assertEqual(self.ids(search="98765"), [self.a.pk])
        self.assertEqual(self.ids(search="acme corp"), [self.a.pk])
        self.assertEqual(self.ids(search=self.c.lead_number), [self.c.pk])

    def test_filters(self):
        self.assertEqual(set(self.ids(status=["QUALIFIED", "LOST"])), {self.b.pk, self.c.pk})
        self.assertEqual(self.ids(source="DIRECT_CONTACT"), [self.b.pk])
        self.assertEqual(self.ids(priority="URGENT"), [self.a.pk])
        self.assertEqual(self.ids(assigned_to="me"), [self.a.pk])
        self.assertEqual(self.ids(assigned_to=str(self.admin2.pk)), [self.b.pk])
        self.assertEqual(self.ids(assigned_to="none"), [self.c.pk])
        self.assertEqual(self.api.get("/api/v1/admin/crm/leads/", {"assigned_to": "bob"}).status_code, 400)
        recent_from = (timezone.now() - timedelta(days=7)).date().isoformat()
        self.assertEqual(set(self.ids(created_from=recent_from)), {self.a.pk, self.b.pk})
        self.assertEqual(self.ids(created_to=(timezone.now() - timedelta(days=30)).date().isoformat()), [self.c.pk])
        self.assertEqual(len(self.ids(follow_up="none")), 3)

    def test_sorting_and_pagination(self):
        self.assertEqual(self.ids(ordering="-priority_rank")[0], self.a.pk)
        self.assertEqual(self.ids(ordering="contact_name"), [self.a.pk, self.b.pk, self.c.pk])
        page = self.api.get("/api/v1/admin/crm/leads/", {"page_size": 2}).json()
        self.assertEqual((page["count"], len(page["results"]), bool(page["next"])), (3, 2, True))


class OverviewAndOptionsTests(CrmApiBase):
    def test_overview_counts_are_real(self):
        self.lead(status=LeadStatus.NEW)
        self.lead(status=LeadStatus.NEW, source=LeadSource.MANUAL)
        won = self.lead(status=LeadStatus.WON, won_at=timezone.now())
        self.lead(status=LeadStatus.LOST, lost_at=timezone.now(), archived_at=timezone.now())  # archived: excluded
        d = self.api.get("/api/v1/admin/crm/overview/").json()
        self.assertEqual(d["total"], 3)
        by_status = {r["status"]: r["count"] for r in d["by_status"]}
        self.assertEqual((by_status["NEW"], by_status["WON"], by_status["LOST"]), (2, 1, 0))
        self.assertEqual({r["source"]: r["count"] for r in d["by_source"]}["MANUAL"], 1)
        self.assertEqual(sum(p["count"] for p in d["trend"]["points"]), 3)
        self.assertEqual(sum(p["count"] for p in d["won_lost"]["won"]), 1)
        self.assertEqual(d["trend"]["unit"], "week")
        mine = self.api.get("/api/v1/admin/crm/overview/", {"assigned_to": "me"}).json()
        self.assertEqual(mine["total"], 0)
        self.assertEqual(won.status, "WON")

    def test_overview_validates_dates(self):
        self.assertEqual(self.api.get("/api/v1/admin/crm/overview/", {"from": "nope"}).status_code, 400)
        self.assertEqual(self.api.get("/api/v1/admin/crm/overview/", {"from": "2026-02-01", "to": "2026-01-01"}).status_code, 400)
        d = self.api.get("/api/v1/admin/crm/overview/", {"from": "2026-01-01", "to": "2026-01-10"}).json()
        self.assertEqual((d["trend"]["unit"], len(d["trend"]["points"])), ("day", 10))

    def test_options_only_lists_active_admins(self):
        User.objects.create_user("gone@example.com", PASSWORD, role=Role.ADMIN, is_active=False)
        staff = {s["email"] for s in self.api.get("/api/v1/admin/crm/options/").json()["staff"]}
        self.assertEqual(staff, {"super@example.com", "admin@example.com", "admin2@example.com"})


class OrganizationBoundaryTests(CrmApiBase):
    def test_match_and_link_existing_organization_creates_nothing(self):
        org = ClientOrganization.objects.create(organization_name="Analytical Engines", primary_contact_name="Ada",
                                                primary_contact_email="ada@engines.test")
        ClientOrganization.objects.create(organization_name="Unrelated", primary_contact_name="X", primary_contact_email="x@other.test")
        lead = self.lead(company_name="Analytical Engines")
        counts = (ClientOrganization.objects.count(), User.objects.count(), ClientMembership.objects.count(),
                  ClientInvitation.objects.count(), ClientProject.objects.count())
        matches = self.api.get(f"/api/v1/admin/crm/leads/{lead.pk}/organization-matches/").json()
        self.assertEqual([m["id"] for m in matches], [org.pk])
        res = self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/link-organization/", {"organization": org.pk}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["organization"]["id"], org.pk)
        org.refresh_from_db()
        self.assertEqual(org.organization_status, "PENDING")  # never approved automatically
        self.assertEqual(self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/link-organization/", {"organization": 99999}, format="json").status_code, 404)
        self.assertEqual(self.api.post(f"/api/v1/admin/crm/leads/{lead.pk}/link-organization/", {"organization": None}, format="json").status_code, 200)
        self.assertEqual(counts, (ClientOrganization.objects.count(), User.objects.count(), ClientMembership.objects.count(),
                                  ClientInvitation.objects.count(), ClientProject.objects.count()))

    @override_settings(**EMAIL_ON)
    def test_inquiry_email_links_the_new_lead(self):
        c = APIClient()
        with self.captureOnCommitCallbacks(execute=True):
            res = c.post("/api/v1/inquiries/", {"inquiry_type": "general", "name": "Visitor", "email": "v@example.com",
                                                "description": "Hello, I would like to discuss a project."}, format="json")
        self.assertEqual(res.status_code, 201)
        lead = Lead.objects.get()
        team_mail = next(m for m in mail.outbox if m.to == ["team@example.com"])
        self.assertIn(f"/admin/crm/leads/{lead.pk}", team_mail.body)
        self.assertEqual(LeadStatusChange.objects.filter(lead=lead).count(), 1)
