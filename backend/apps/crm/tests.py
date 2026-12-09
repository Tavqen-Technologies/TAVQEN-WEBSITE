"""CRM foundation tests (Phase 1, Milestone 1): inquiry -> lead integration,
the existing-inquiry migration, history integrity and permission boundaries."""

from __future__ import annotations

import importlib
import io
from datetime import timedelta
from types import SimpleNamespace
from unittest import mock

from django.apps import apps as global_apps
from django.core.cache import cache
from django.core.management import call_command
from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import ProtectedError
from django.test import TestCase
from django.urls import get_resolver
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.audit.models import AuditLog
from apps.client_portal.models import ClientOrganization
from apps.inquiries.models import ProjectInquiry

from .models import Lead, LeadActivity, LeadAssignment, LeadSource, LeadStatus, LeadStatusChange
from .permissions import IsCrmStaff, is_crm_staff
from .services import CLOSED_REVIEW_SUMMARY, lead_from_inquiry
from .timeutils import business_now, business_tz

PASSWORD = "Str0ng-Test-Passw0rd!"
migration_0002 = importlib.import_module("apps.crm.migrations.0002_import_existing_inquiries")


def run_import_migration():
    """Run the data migration's forward function against the current models."""
    migration_0002.import_inquiries(global_apps, None)


def make_inquiry(**overrides) -> ProjectInquiry:
    data = {
        "inquiry_type": "project", "name": "Ada Lovelace", "email": "ada@example.com", "phone": "+44 20 0000",
        "company": "Analytical Engines", "project_type": "web", "description": "We need a new website for our company.",
        "budget_range": "$5k – $15k", "timeline": "1 – 3 months",
    }
    data.update(overrides)
    return ProjectInquiry.objects.create(**data)


class InquiryIntegrationTests(TestCase):
    """POST /api/v1/inquiries/ keeps its contract and creates a lead."""

    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def submit(self, **overrides):
        data = {
            "inquiry_type": "project", "name": "Grace Hopper", "email": "Grace@Example.com", "phone": "+1 555 0100",
            "company": "Navy Labs", "project_type": "mobile", "description": "We would like a mobile app for field teams.",
            "budget_range": "$15k – $50k", "timeline": "3 – 6 months", "website": "",
        }
        data.update(overrides)
        return self.client.post("/api/v1/inquiries/", data, format="json")

    def test_new_inquiry_creates_lead(self):
        with self.captureOnCommitCallbacks(execute=True) as callbacks:
            res = self.submit()
        self.assertEqual(res.status_code, 201, res.content)
        inq = ProjectInquiry.objects.get()
        # Response contract unchanged: same keys, same reference format, no CRM data.
        self.assertEqual(res.json(), {"ok": True, "reference": f"INQ-{inq.pk:05d}"})
        self.assertEqual(len(callbacks), 1)  # notification still scheduled

        lead = Lead.objects.get()
        self.assertEqual(lead.inquiry, inq)
        self.assertEqual(lead.lead_number, f"LEAD-{lead.pk:05d}")
        self.assertEqual(lead.source, LeadSource.WEBSITE_CONTACT_FORM)
        self.assertEqual(lead.status, LeadStatus.NEW)
        self.assertEqual(lead.priority, "NORMAL")
        self.assertEqual((lead.contact_name, lead.email, lead.phone, lead.company_name), (inq.name, inq.email, inq.phone, inq.company))
        self.assertEqual((lead.service_interest, lead.budget_range, lead.timeline), ("mobile", inq.budget_range, inq.timeline))
        self.assertEqual(lead.description, inq.description)
        self.assertEqual(lead.subject, "Start a project: Mobile application")
        self.assertEqual(lead.website, "")  # not guessed
        self.assertIsNone(lead.assigned_to)
        self.assertIsNone(lead.organization)
        self.assertEqual(lead.created_at, inq.created_at)

        change = lead.status_changes.get()
        self.assertEqual((change.from_status, change.to_status), ("", LeadStatus.NEW))
        self.assertFalse(lead.activities.exists())
        entry = AuditLog.objects.get(resource="crm-lead")
        self.assertEqual(entry.object_id, str(lead.pk))
        self.assertEqual(entry.changes["event"], "created_from_inquiry")
        self.assertIsNone(entry.actor)

    def test_does_not_create_accounts_or_organizations(self):
        users, orgs = User.objects.count(), ClientOrganization.objects.count()
        self.assertEqual(self.submit().status_code, 201)
        self.assertEqual((User.objects.count(), ClientOrganization.objects.count()), (users, orgs))

    def test_general_inquiry_without_project_type(self):
        self.assertEqual(self.submit(inquiry_type="general", project_type="").status_code, 201)
        lead = Lead.objects.get()
        self.assertEqual((lead.subject, lead.service_interest), ("General inquiry", ""))

    def test_explicit_source_context(self):
        self.assertEqual(self.submit(source_context="product").status_code, 201)
        self.assertEqual(self.submit(source_context=" Service ", email="b@example.com").status_code, 201)
        self.assertEqual(
            list(Lead.objects.order_by("pk").values_list("source", flat=True)),
            [LeadSource.PRODUCT_INQUIRY, LeadSource.SERVICE_INQUIRY],
        )

    def test_unknown_source_context_is_ignored_not_rejected(self):
        for i, ctx in enumerate(["referral", "MANUAL", "x" * 500, ""]):
            self.assertEqual(self.submit(source_context=ctx, email=f"u{i}@example.com").status_code, 201)
        self.assertEqual(set(Lead.objects.values_list("source", flat=True)), {LeadSource.WEBSITE_CONTACT_FORM})

    def test_honeypot_still_discards_silently(self):
        res = self.submit(website="http://spam.example")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json(), {"ok": True})
        self.assertFalse(ProjectInquiry.objects.exists())
        self.assertFalse(Lead.objects.exists())

    def test_validation_errors_unchanged(self):
        res = self.submit(email="nope", description="short", project_type="")
        self.assertEqual(res.status_code, 400)
        self.assertTrue({"email", "description"} <= set(res.json()["error"]["fields"]))
        self.assertFalse(Lead.objects.exists())

    def test_inquiry_kept_when_lead_creation_raises(self):
        with mock.patch("apps.crm.services.lead_from_inquiry", side_effect=RuntimeError("boom")), \
                self.assertLogs("apps.crm.services", level="ERROR"), \
                self.captureOnCommitCallbacks(execute=True) as callbacks:
            res = self.submit()
        self.assertEqual(res.status_code, 201)
        inq = ProjectInquiry.objects.get()
        self.assertEqual(res.json()["reference"], f"INQ-{inq.pk:05d}")
        self.assertEqual(len(callbacks), 1)
        self.assertFalse(Lead.objects.exists())

    def test_partial_crm_write_is_rolled_back_but_inquiry_kept(self):
        """A database error after the lead row was inserted rolls back only the CRM savepoint."""
        with mock.patch.object(LeadStatusChange.objects, "create", side_effect=DatabaseError("disk full")), \
                self.assertLogs("apps.crm.services", level="ERROR"):
            res = self.submit()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(ProjectInquiry.objects.count(), 1)
        self.assertFalse(Lead.objects.exists())
        self.assertFalse(AuditLog.objects.filter(resource="crm-lead").exists())

    def test_sync_command_recovers_missing_lead(self):
        with mock.patch("apps.crm.services.lead_from_inquiry", side_effect=RuntimeError("boom")), \
                self.assertLogs("apps.crm.services", level="ERROR"):
            self.submit()
        out = io.StringIO()
        call_command("sync_inquiry_leads", "--dry-run", stdout=out)
        self.assertIn("1 lead(s) would be created", out.getvalue())
        self.assertFalse(Lead.objects.exists())
        call_command("sync_inquiry_leads", stdout=io.StringIO())
        call_command("sync_inquiry_leads", stdout=io.StringIO())  # rerun: nothing new
        self.assertEqual(Lead.objects.count(), 1)
        self.assertEqual(AuditLog.objects.get(resource="crm-lead").changes["event"], "synced_from_inquiry")


class ExistingInquiryMigrationTests(TestCase):
    def setUp(self):
        past = timezone.now() - timedelta(days=30)
        self.new = make_inquiry(name="New One", email="new@example.com")
        self.progress = make_inquiry(name="In Progress", email="prog@example.com", status="in_progress", internal_notes="Called on Monday.")
        self.closed = make_inquiry(name="Closed One", email="closed@example.com", status="closed", inquiry_type="general", project_type="")
        self.spam = make_inquiry(name="Spammer", email="spam@example.com", status="spam", internal_notes="obvious spam")
        ProjectInquiry.objects.filter(pk=self.new.pk).update(created_at=past)
        self.before = {i.pk: (i.status, i.internal_notes, i.updated_at) for i in ProjectInquiry.objects.all()}

    def test_status_mapping(self):
        run_import_migration()
        self.assertEqual(Lead.objects.get(inquiry=self.new).status, LeadStatus.NEW)
        self.assertEqual(Lead.objects.get(inquiry=self.progress).status, LeadStatus.CONTACTED)
        self.assertEqual(Lead.objects.get(inquiry=self.closed).status, LeadStatus.NEW)
        for lead in Lead.objects.all():
            change = lead.status_changes.get()
            self.assertEqual((change.from_status, change.to_status), ("", lead.status))
            self.assertIn("Imported from website inquiry", change.reason)
            self.assertEqual(lead.source, LeadSource.WEBSITE_CONTACT_FORM)

    def test_spam_is_skipped(self):
        run_import_migration()
        self.assertFalse(Lead.objects.filter(inquiry=self.spam).exists())
        self.assertEqual(Lead.objects.count(), 3)

    def test_closed_inquiry_gets_manual_review_activity(self):
        run_import_migration()
        lead = Lead.objects.get(inquiry=self.closed)
        activity = lead.activities.get(kind=LeadActivity.Kind.SYSTEM)
        self.assertEqual(activity.summary, CLOSED_REVIEW_SUMMARY)
        self.assertIn(f"INQ-{self.closed.pk:05d}", activity.body)
        self.assertIsNone(lead.won_at)
        self.assertIsNone(lead.lost_at)
        self.assertFalse(Lead.objects.get(inquiry=self.new).activities.exists())

    def test_internal_notes_copied_and_originals_preserved(self):
        run_import_migration()
        note = Lead.objects.get(inquiry=self.progress).activities.get(kind=LeadActivity.Kind.NOTE)
        self.assertEqual(note.body, "Called on Monday.")
        after = {i.pk: (i.status, i.internal_notes, i.updated_at) for i in ProjectInquiry.objects.all()}
        self.assertEqual(after, self.before)  # inquiries untouched (incl. spam notes)

    def test_copies_details_and_original_date(self):
        run_import_migration()
        lead = Lead.objects.get(inquiry=self.new)
        self.new.refresh_from_db()
        self.assertEqual(lead.created_at, self.new.created_at)
        self.assertEqual(lead.lead_number, f"LEAD-{lead.pk:05d}")
        self.assertEqual((lead.contact_name, lead.email, lead.company_name), ("New One", "new@example.com", "Analytical Engines"))
        self.assertEqual(lead.subject, "Start a project: Web application")
        self.assertEqual(Lead.objects.get(inquiry=self.closed).subject, "General inquiry")
        self.assertEqual(AuditLog.objects.filter(resource="crm-lead", changes__event="imported_from_inquiry").count(), 3)

    def test_idempotent_rerun(self):
        run_import_migration()
        counts = (Lead.objects.count(), LeadStatusChange.objects.count(), LeadActivity.objects.count(), AuditLog.objects.count())
        run_import_migration()
        run_import_migration()
        self.assertEqual(
            (Lead.objects.count(), LeadStatusChange.objects.count(), LeadActivity.objects.count(), AuditLog.objects.count()), counts
        )

    def test_skips_inquiries_already_linked(self):
        with transaction.atomic():
            existing = lead_from_inquiry(self.new)
        run_import_migration()
        self.assertEqual(Lead.objects.filter(inquiry=self.new).get(), existing)
        self.assertEqual(Lead.objects.count(), 3)

    def test_runtime_service_applies_same_rules(self):
        with transaction.atomic():
            self.assertIsNone(lead_from_inquiry(self.spam))
            closed = lead_from_inquiry(self.closed)
            progress = lead_from_inquiry(self.progress)
        self.assertEqual(closed.status, LeadStatus.NEW)
        self.assertTrue(closed.activities.filter(kind=LeadActivity.Kind.SYSTEM, summary=CLOSED_REVIEW_SUMMARY).exists())
        self.assertEqual(progress.status, LeadStatus.CONTACTED)
        self.assertEqual(progress.activities.get(kind=LeadActivity.Kind.NOTE).body, "Called on Monday.")


class IntegrityTests(TestCase):
    def test_one_lead_per_inquiry(self):
        inq = make_inquiry()
        with transaction.atomic():
            first = lead_from_inquiry(inq)
            self.assertEqual(lead_from_inquiry(inq), first)  # idempotent
        self.assertEqual(Lead.objects.count(), 1)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Lead.objects.create(inquiry=inq, contact_name="Dup", email="d@example.com", source=LeadSource.MANUAL)

    def test_lead_numbers_unique(self):
        leads = [Lead.objects.create(contact_name=f"M{i}", email=f"m{i}@example.com", source=LeadSource.MANUAL) for i in range(5)]
        with transaction.atomic():
            leads.append(lead_from_inquiry(make_inquiry()))
        numbers = [Lead.objects.get(pk=lead.pk).lead_number for lead in leads]
        self.assertEqual(len(set(numbers)), 6)
        self.assertTrue(all(n == f"LEAD-{lead.pk:05d}" for n, lead in zip(numbers, leads)))
        with self.assertRaises(IntegrityError), transaction.atomic():
            Lead.objects.filter(pk=leads[1].pk).update(lead_number=numbers[0])

    def test_manual_lead_without_inquiry(self):
        lead = Lead.objects.create(contact_name="Walk In", email="w@example.com", source=LeadSource.DIRECT_CONTACT)
        self.assertIsNone(lead.inquiry)
        self.assertTrue(lead.lead_number.startswith("LEAD-"))

    def test_invalid_choice_rejected_by_database(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Lead.objects.create(contact_name="X", email="x@example.com", source="GUESSED")
        with self.assertRaises(IntegrityError), transaction.atomic():
            Lead.objects.create(contact_name="X", email="x@example.com", source=LeadSource.MANUAL, status="SPAM")

    def test_history_is_append_only(self):
        lead = Lead.objects.create(contact_name="H", email="h@example.com", source=LeadSource.MANUAL)
        change = LeadStatusChange.objects.create(lead=lead, from_status="", to_status=LeadStatus.NEW)
        assignment = LeadAssignment.objects.create(lead=lead, note="first")
        for row in (change, assignment):
            with self.assertRaises(ValueError):
                row.save()
            with self.assertRaises(ValueError):
                row.delete()

    def test_deleting_inquiry_keeps_lead(self):
        admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN)
        inq = make_inquiry()
        with transaction.atomic():
            lead = lead_from_inquiry(inq)
        client = APIClient()
        client.force_authenticate(admin)
        self.assertEqual(client.delete(f"/api/v1/admin/inquiries/{inq.pk}/").status_code, 204)
        lead.refresh_from_db()
        self.assertIsNone(lead.inquiry)
        self.assertEqual(lead.status_changes.count(), 1)

    def test_organization_link_is_protected(self):
        org = ClientOrganization.objects.create(organization_name="Acme", primary_contact_name="A", primary_contact_email="a@acme.test")
        Lead.objects.create(contact_name="A", email="a@acme.test", source=LeadSource.REFERRAL, organization=org)
        with self.assertRaises(ProtectedError):
            org.delete()

    def test_deleting_staff_user_keeps_lead(self):
        admin = User.objects.create_user("owner@example.com", PASSWORD, role=Role.ADMIN)
        lead = Lead.objects.create(contact_name="A", email="a@example.com", source=LeadSource.MANUAL, assigned_to=admin, created_by=admin)
        admin.delete()
        lead.refresh_from_db()
        self.assertIsNone(lead.assigned_to)
        self.assertIsNone(lead.created_by)


class PermissionBoundaryTests(TestCase):
    def setUp(self):
        self.superadmin = User.objects.create_superuser("super@example.com", PASSWORD)
        self.admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN)
        self.editor = User.objects.create_user("editor@example.com", PASSWORD, role=Role.EDITOR)
        self.client_user = User.objects.create_user("client@example.com", PASSWORD, role=Role.CLIENT)
        self.inactive_admin = User.objects.create_user("gone@example.com", PASSWORD, role=Role.ADMIN, is_active=False)

    def test_crm_access_follows_permissions(self):
        from django.contrib.auth.models import AnonymousUser

        sales = User.objects.create_user("sales@example.com", PASSWORD, role=Role.SALES_TEAM)
        seo = User.objects.create_user("seo@example.com", PASSWORD, role=Role.SEO_TEAM)
        allowed = {self.superadmin: True, self.admin: True, sales: True, self.editor: False, seo: False,
                   self.client_user: False, self.inactive_admin: False, AnonymousUser(): False}
        perm = IsCrmStaff()
        view = SimpleNamespace(permission_resource="leads", action="list")
        for user, expected in allowed.items():
            self.assertEqual(is_crm_staff(user), expected, user)
            self.assertEqual(perm.has_permission(SimpleNamespace(user=user, method="GET"), view), expected, user)

    def test_every_crm_and_proposal_staff_route_requires_crm_staff(self):
        """(Replaces the Milestone 1 "no CRM routes" check now that the staff API exists.)
        Every route served by CRM or proposal staff views is guarded by IsCrmStaff;
        the only other proposal routes are the token-based public views."""
        def walk(patterns):
            for p in patterns:
                if hasattr(p, "url_patterns"):
                    yield from walk(p.url_patterns)
                else:
                    cb = p.callback
                    yield getattr(cb, "cls", None) or getattr(cb, "view_class", None) or cb

        views = {v for v in walk(get_resolver().url_patterns) if getattr(v, "__module__", "").startswith(("apps.crm", "apps.proposals"))}
        self.assertTrue(views)
        for v in views:
            if v.__module__ == "apps.proposals.views_public":
                self.assertEqual(list(v.authentication_classes), [], v)
                continue
            self.assertIn(IsCrmStaff, list(v.permission_classes), v)
            # ...and declares which permission resource it belongs to.
            self.assertIn(getattr(v, "permission_resource", None), {"leads", "proposals", "proposal_templates", "proposal_settings"}, v)

    def test_inquiry_admin_api_does_not_expose_crm(self):
        inq = make_inquiry(internal_notes="secret")
        with transaction.atomic():
            lead = lead_from_inquiry(inq)
        LeadActivity.objects.create(lead=lead, summary="Private call notes", body="Budget is flexible")
        c = APIClient()
        c.force_authenticate(self.admin)
        body = c.get(f"/api/v1/admin/inquiries/{inq.pk}/").json()
        self.assertEqual(set(body), {
            "id", "inquiry_type", "inquiry_type_label", "name", "email", "phone", "company", "project_type",
            "project_type_label", "description", "budget_range", "timeline", "reference_url", "preferred_contact",
            "status", "internal_notes", "ip_address", "created_at", "updated_at",
            # Phase 3: all services the visitor selected (their own submission, not CRM data).
            "services", "services_labels",
        })
        self.assertNotIn("Private call notes", str(body))
        for user in (self.editor, self.client_user):
            c.force_authenticate(user)
            self.assertEqual(c.get(f"/api/v1/admin/inquiries/{inq.pk}/").status_code, 403)

    def test_business_timezone(self):
        self.assertEqual(str(business_tz()), "Asia/Kolkata")
        self.assertEqual(business_now().utcoffset(), timedelta(hours=5, minutes=30))
