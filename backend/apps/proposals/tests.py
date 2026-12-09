"""Proposal system tests: pricing, lifecycle and versioning, immutability, tax
snapshots, PDF security, secure links, client responses, CRM sync, audit and
the Client Portal onboarding boundary."""

from __future__ import annotations

import hashlib
import io
import shutil
import tempfile
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.audit.models import AuditLog
from apps.client_portal.models import ClientInvitation, ClientMembership, ClientOrganization, ClientProject
from apps.crm.models import Lead, LeadSource, LeadStatus
from apps.crm.timeutils import business_today

from . import pricing, services
from .models import (
    Proposal,
    ProposalAccessLink,
    ProposalResponse,
    ProposalSettings,
    ProposalStatus,
    ProposalTemplate,
    ProposalVersion,
    TaxRate,
)
from .pdf import render_version
from .throttles import ProposalResponseThrottle

PASSWORD = "Str0ng-Test-Passw0rd!"
TMP_PRIVATE = tempfile.mkdtemp(prefix="tavqen-test-proposals-")
EMAIL_ON = dict(EMAIL_ENABLED=True, EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", NOTIFY_EMAILS=["team@example.com"])
D = Decimal


class PricingTests(SimpleTestCase):
    def calc(self, items, dtype="NONE", dval="0", taxes=(), schedule=()):
        return pricing.calculate(items=[(D(q), D(p)) for q, p in items], discount_type=dtype, discount_value=D(dval),
                                 taxes=[pricing.TaxLine(n, D(r)) for n, r in taxes], schedule=list(schedule))

    def test_totals_discount_and_tax(self):
        t = self.calc([("1", "50000.00"), ("10", "8000.50")], "PERCENT", "10", [("GST", "18")])
        self.assertEqual((t.subtotal, t.discount_amount, t.taxable_amount), (D("130005.00"), D("13000.50"), D("117004.50")))
        self.assertEqual((t.taxes[0].amount, t.tax_total, t.total), (D("21060.81"), D("21060.81"), D("138065.31")))

    def test_rounding_is_half_up_per_line(self):
        t = self.calc([("3", "0.335"), ("1", "0.005")])  # 1.005 -> 1.01 ; 0.005 -> 0.01
        self.assertEqual(t.line_totals, [D("1.01"), D("0.01")])
        self.assertEqual(t.total, D("1.02"))

    def test_multiple_taxes_not_compounded_and_fixed_discount(self):
        t = self.calc([("2", "100")], "FIXED", "50", [("CGST", "9"), ("SGST", "9")])
        self.assertEqual((t.taxable_amount, t.tax_total, t.total), (D("150.00"), D("27.00"), D("177.00")))

    def test_invalid_values(self):
        with self.assertRaises(ValidationError):
            self.calc([("0", "10")])
        with self.assertRaises(ValidationError):
            self.calc([("1", "-1")])
        with self.assertRaises(ValidationError):
            self.calc([("1", "100")], "FIXED", "100.01")
        with self.assertRaises(ValidationError):
            self.calc([("1", "100")], "PERCENT", "101")
        with self.assertRaises(ValidationError):
            self.calc([("1", "100")], taxes=[("X", "150")])

    def test_schedule_percentages_absorb_rounding(self):
        s = [pricing.ScheduleLine("A", D("33.333"), None), pricing.ScheduleLine("B", D("33.333"), None), pricing.ScheduleLine("C", D("33.334"), None)]
        t = self.calc([("1", "100.01")], schedule=s)
        self.assertTrue(t.schedule_balanced)
        self.assertEqual(sum(t.schedule_amounts), t.total)
        self.assertEqual(t.schedule_amounts[:2], [D("33.34"), D("33.34")])

    def test_schedule_rules(self):
        partial = self.calc([("1", "1000")], schedule=[pricing.ScheduleLine("Advance", D("30"), None)])
        self.assertFalse(partial.schedule_balanced)
        exact = self.calc([("1", "1000")], schedule=[pricing.ScheduleLine("A", None, D("400")), pricing.ScheduleLine("B", None, D("600"))])
        self.assertTrue(exact.schedule_balanced)
        with self.assertRaises(ValidationError):  # over 100%
            self.calc([("1", "1000")], schedule=[pricing.ScheduleLine("A", D("60"), None), pricing.ScheduleLine("B", D("50"), None)])
        with self.assertRaises(ValidationError):  # amounts over the total
            self.calc([("1", "1000")], schedule=[pricing.ScheduleLine("A", None, D("1000.01"))])
        with self.assertRaises(ValidationError):  # mixed
            self.calc([("1", "1000")], schedule=[pricing.ScheduleLine("A", D("50"), None), pricing.ScheduleLine("B", None, D("500"))])


@override_settings(PRIVATE_MEDIA_ROOT=TMP_PRIVATE)
class ProposalBase(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_PRIVATE, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user("admin@example.com", PASSWORD, role=Role.ADMIN, first_name="Ann")
        self.admin2 = User.objects.create_user("admin2@example.com", PASSWORD, role=Role.ADMIN)
        self.editor = User.objects.create_user("editor@example.com", PASSWORD, role=Role.EDITOR)
        self.client_user = User.objects.create_user("client@example.com", PASSWORD, role=Role.CLIENT)
        self.gst = TaxRate.objects.create(name="GST", rate=D("18"))
        self.lead = Lead.objects.create(contact_name="Ada Lovelace", email="ada@engines.test", company_name="Analytical Engines",
                                        source=LeadSource.REFERRAL, status=LeadStatus.QUALIFIED, subject="Website rebuild", assigned_to=self.admin2)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)
        self.anon = APIClient()

    def payload(self, **over):
        data = {
            "title": "Website rebuild", "client_name": "Ada Lovelace", "client_company": "Analytical Engines", "client_email": "ada@engines.test",
            "currency": "INR", "valid_until": (business_today() + timedelta(days=10)).isoformat(),
            "project_description": "A new marketing site.", "scope_of_work": "Design and build.",
            "line_items": [{"name": "Design", "quantity": "1", "unit": "project", "unit_price": "50000.00"},
                           {"name": "Development", "quantity": "10", "unit": "day", "unit_price": "8000.50", "category": "DEVELOPMENT"}],
            "discount_type": "PERCENT", "discount_value": "10", "tax_rates": [self.gst.pk],
            "payment_schedule": [{"description": "Advance", "percentage": "30", "due_condition": "On signing"},
                                 {"description": "Final", "percentage": "70", "due_condition": "On launch"}],
            "deliverables": [{"title": "Responsive website", "quantity": "8 pages"}],
            "phases": [{"name": "Discovery", "duration": "1 week", "sequence": "Week 1"}],
            # Client-supplied totals must be ignored:
            "total": "1.00", "subtotal": "1.00",
        }
        data.update(over)
        return data

    def create(self, **kw):
        res = self.api.post("/api/v1/admin/proposals/proposals/", {"lead": self.lead.pk, **kw}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        return Proposal.objects.get(pk=res.json()["id"])

    def url(self, p, suffix=""):
        return f"/api/v1/admin/proposals/proposals/{p.pk}/{suffix}"

    def save(self, p, **over):
        return self.api.put(self.url(p, "draft/"), self.payload(**over), format="json")

    def approve(self, p):
        self.assertEqual(self.save(p).status_code, 200)
        for to in ("INTERNAL_REVIEW", "APPROVED"):
            res = self.api.post(self.url(p, "transition/"), {"to_status": to}, format="json")
            self.assertEqual(res.status_code, 200, res.content)

    def send(self, p, **kw):
        self.approve(p)
        res = self.api.post(self.url(p, "send/"), kw, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()

    def token_for(self, delivery: dict) -> str:
        return delivery["manual_link"].rsplit("/", 1)[-1]

    def public(self, token, suffix=""):
        return f"/api/v1/proposal-access/{token}/{suffix}"


class LifecycleTests(ProposalBase):
    def test_create_from_lead(self):
        ProposalSettings.objects.update_or_create(pk=1, defaults={"default_terms_and_conditions": "Standard terms.", "default_validity_days": 21})
        p = self.create()
        v = p.current_version
        self.assertTrue(p.proposal_number.startswith(f"PRO-{business_today().year}-"))
        self.assertEqual((p.status, v.version_number, v.client_email, v.client_company, v.currency), ("DRAFT", 1, "ada@engines.test", "Analytical Engines", "INR"))
        self.assertEqual(v.valid_until, business_today() + timedelta(days=21))
        self.assertEqual(v.terms_and_conditions, "Standard terms.")
        self.assertEqual(p.title, "Website rebuild")
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, LeadStatus.PROPOSAL_PREP)  # synced from QUALIFIED
        self.assertTrue(self.lead.activities.filter(summary=f"Proposal {p.proposal_number} created").exists())
        self.assertTrue(AuditLog.objects.filter(resource="proposal", object_id=str(p.pk), changes__event="created").exists())
        self.assertEqual(self.api.get(f"/api/v1/admin/crm/leads/{self.lead.pk}/").json()["proposal_count"], 1)

    def test_create_from_template(self):
        tpl = ProposalTemplate.objects.create(name="Website", content={"scope_of_work": "Template scope", "line_items": [
            {"name": "Setup", "quantity": "1", "unit_price": "1000"}], "tax_rates": [self.gst.pk]})
        p = self.create(template=tpl.pk)
        v = p.current_version
        self.assertEqual((v.scope_of_work, v.line_items.get().name, v.taxes.get().name), ("Template scope", "Setup", "GST"))
        self.assertEqual(v.total, D("1180.00"))
        tpl.is_active = False
        tpl.save()
        self.assertEqual(self.api.post("/api/v1/admin/proposals/proposals/", {"lead": self.lead.pk, "template": tpl.pk}, format="json").status_code, 400)

    def test_save_draft_computes_on_server(self):
        p = self.create()
        res = self.save(p)
        self.assertEqual(res.status_code, 200, res.content)
        pr = res.json()["current_version"]["pricing"]
        self.assertEqual((pr["subtotal"], pr["discount_amount"], pr["tax_total"], pr["total"]), ("130005.00", "13000.50", "21060.81", "138065.31"))
        self.assertEqual([s["amount"] for s in pr["payment_schedule"]], ["41419.59", "96645.72"])
        self.assertEqual(pr["taxes"], [{"name": "GST", "rate": "18", "amount": "21060.81"}])
        self.assertTrue(res.json()["current_version"]["schedule"]["balanced"])

    def test_draft_validation(self):
        p = self.create()
        bad = [
            {"line_items": [{"name": "X", "quantity": "0", "unit_price": "1"}]},
            {"line_items": [{"name": "X", "quantity": "1", "unit_price": "-5"}]},
            {"line_items": [{"name": "X", "quantity": "1.005", "unit_price": "5"}]},
            {"tax_rates": [99999]},
            {"currency": "RUPEES"},
            {"discount_type": "FIXED", "discount_value": "999999"},
            {"payment_schedule": [{"description": "A", "percentage": "80"}, {"description": "B", "percentage": "30"}]},
        ]
        for over in bad:
            self.assertEqual(self.save(p, **over).status_code, 400, over)
        inactive = TaxRate.objects.create(name="Old", rate=D("5"), is_active=False)
        self.assertEqual(self.save(p, tax_rates=[inactive.pk]).status_code, 400)

    def test_review_requires_readiness_and_edits_need_draft(self):
        p = self.create()
        res = self.api.post(self.url(p, "transition/"), {"to_status": "INTERNAL_REVIEW"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("priced item", res.json()["error"]["message"])
        self.assertEqual(self.save(p, payment_schedule=[{"description": "A", "percentage": "50"}]).status_code, 200)
        self.assertEqual(self.api.post(self.url(p, "transition/"), {"to_status": "INTERNAL_REVIEW"}, format="json").status_code, 400)  # unbalanced
        self.approve(p)
        self.assertEqual(self.save(p).status_code, 400)  # approved: not editable
        self.assertEqual(self.api.post(self.url(p, "transition/"), {"to_status": "SENT"}, format="json").status_code, 400)  # only via send
        self.assertEqual(self.api.post(self.url(p, "transition/"), {"to_status": "DRAFT"}, format="json").status_code, 200)
        self.assertEqual(self.save(p).status_code, 200)

    def test_delete_only_unsent_drafts(self):
        p = self.create()
        self.assertEqual(self.api.delete(self.url(p)).status_code, 204)
        p2 = self.create()
        self.send(p2)
        self.assertEqual(self.api.delete(self.url(p2)).status_code, 400)


class SendAndVersionTests(ProposalBase):
    def test_send_locks_version_stores_pdf_and_issues_link(self):
        p = self.create()
        d = self.send(p)
        p.refresh_from_db()
        v = p.current_version
        self.assertEqual(p.status, "SENT")
        self.assertIsNotNone(v.locked_at)
        data = v.pdf_file.open("rb").read()
        self.assertTrue(data.startswith(b"%PDF"))
        self.assertEqual(hashlib.sha256(data).hexdigest(), v.pdf_sha256)
        self.assertEqual(d["delivery"]["delivery_status"], "manual")  # SMTP not configured in tests
        self.assertFalse(d["delivery"]["emailed"])
        token = self.token_for(d["delivery"])
        link = ProposalAccessLink.objects.get()
        self.assertEqual(link.token_hash, hashlib.sha256(token.encode()).hexdigest())
        self.assertNotIn(link.token_hash, str(d))  # hash never returned
        self.assertNotIn("token", str(d["links"]))
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, LeadStatus.PROPOSAL_SENT)
        self.assertTrue(AuditLog.objects.filter(resource="proposal", changes__event="sent").exists())

    @override_settings(**EMAIL_ON)
    def test_send_by_email_does_not_return_link(self):
        p = self.create()
        d = self.send(p, message="Looking forward to working together.")
        self.assertEqual(d["delivery"]["delivery_status"], "emailed")
        self.assertNotIn("manual_link", d["delivery"])
        msg = mail.outbox[-1]
        self.assertEqual(msg.to, ["ada@engines.test"])
        self.assertIn("/proposal/", msg.body)
        self.assertIn("Looking forward", msg.body)

    def test_sent_version_is_immutable_and_revision_creates_new_version(self):
        p = self.create()
        token = self.token_for(self.send(p)["delivery"])
        v1 = p.current_version
        v1.refresh_from_db()
        self.assertEqual(self.save(p, title="Changed").status_code, 400)
        with self.assertRaises(ValidationError):
            services.apply_content(v1, {"title": "x", "line_items": []})
        self.assertEqual(self.api.post(self.url(p, "revise/"), {}, format="json").status_code, 400)  # reason required
        res = self.api.post(self.url(p, "revise/"), {"reason": "Client asked for a smaller scope"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        p.refresh_from_db()
        self.assertEqual((p.status, p.current_version.version_number), ("DRAFT", 2))
        self.assertEqual(p.current_version.revision_reason, "Client asked for a smaller scope")
        self.assertEqual(self.save(p, line_items=[{"name": "Design", "quantity": "1", "unit_price": "40000"}]).status_code, 200)
        old = ProposalVersion.objects.get(pk=v1.pk)
        self.assertEqual((old.total, old.title, old.line_items.count()), (D("138065.31"), "Website rebuild", 2))  # untouched
        self.assertTrue(old.pdf_file)
        self.assertEqual(self.anon.get(self.public(token)).status_code, 404)  # old link cannot reach v2
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, LeadStatus.NEGOTIATION)
        self.assertEqual([v["version_number"] for v in res.json()["versions"]], [2, 1])

    def test_tax_change_never_alters_sent_version(self):
        p = self.create()
        self.send(p)
        v = p.current_version
        v.refresh_from_db()
        sha = v.pdf_sha256
        self.gst.rate = D("28")
        self.gst.save()
        v.refresh_from_db()
        self.assertEqual((v.taxes.get().rate, v.tax_total, v.pdf_sha256), (D("18.000"), D("21060.81"), sha))
        res = self.api.get(self.url(p, "pdf/"))
        self.assertEqual(hashlib.sha256(b"".join(res.streaming_content)).hexdigest(), sha)

    def test_revision_keeps_snapshot_of_deactivated_tax(self):
        p = self.create()
        self.send(p)
        self.gst.is_active = False
        self.gst.save()
        self.api.post(self.url(p, "revise/"), {"reason": "Update"}, format="json")
        p.refresh_from_db()
        self.assertEqual(p.current_version.taxes.get().rate, D("18.000"))

    def test_withdraw_requires_reason_and_revokes_links(self):
        p = self.create()
        token = self.token_for(self.send(p)["delivery"])
        self.assertEqual(self.api.post(self.url(p, "transition/"), {"to_status": "WITHDRAWN"}, format="json").status_code, 400)
        self.assertEqual(self.api.post(self.url(p, "transition/"), {"to_status": "WITHDRAWN", "reason": "Scope changed"}, format="json").status_code, 200)
        self.assertEqual(self.anon.get(self.public(token)).status_code, 404)
        self.assertFalse(ProposalAccessLink.objects.filter(revoked_at__isnull=True).exists())

    def test_rotate_and_revoke_links(self):
        p = self.create()
        old_token = self.token_for(self.send(p)["delivery"])
        link = ProposalAccessLink.objects.get()
        res = self.api.post(self.url(p, f"links/{link.pk}/rotate/"), {}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        new_token = self.token_for(res.json()["delivery"])
        self.assertEqual(self.anon.get(self.public(old_token)).status_code, 404)
        self.assertEqual(self.anon.get(self.public(new_token)).status_code, 200)
        new_link = ProposalAccessLink.objects.get(revoked_at__isnull=True)
        self.assertEqual(self.api.post(self.url(p, f"links/{new_link.pk}/revoke/"), {}, format="json").status_code, 200)
        self.assertEqual(self.anon.get(self.public(new_token)).status_code, 404)

    def test_draft_pdf_and_long_content_render(self):
        p = self.create()
        long_text = ("Lorem ipsum dolor sit amet " * 230 + "\n\n") * 3  # just under the 20,000-character field limit + "https://example.com/" + "x" * 300
        self.assertEqual(self.save(p, scope_of_work=long_text, line_items=[
            {"name": "Huge item", "description": long_text[:5000], "quantity": "1", "unit_price": "10"}] * 30).status_code, 200)
        res = self.api.get(self.url(p, "pdf/"))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Content-Type"], "application/pdf")
        self.assertIn("-draft.pdf", res["Content-Disposition"])
        self.assertTrue(res.content.startswith(b"%PDF"))
        p.refresh_from_db()
        self.assertGreater(render_version(p.current_version).count(b"/Type /Page"), 3)


class PublicAccessTests(ProposalBase):
    def setUp(self):
        super().setUp()
        self.p = self.create()
        self.p.internal_notes = "INTERNAL-SECRET margin is 40%"
        self.p.save()
        self.token = self.token_for(self.send(self.p)["delivery"])

    def test_view_marks_viewed_once_and_hides_internal_data(self):
        res = self.anon.get(self.public(self.token))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Cache-Control"], "private, no-store")
        self.assertIn("noindex", res["X-Robots-Tag"])
        body = str(res.json())
        for secret in ("INTERNAL-SECRET", "internal_notes", "admin2@example.com", "admin@example.com", "lead_number", "token_hash", "/admin/"):
            self.assertNotIn(secret, body)
        self.assertEqual(res.json()["document"]["pricing"]["total"], "138065.31")
        self.assertTrue(res.json()["state"]["can_respond"])
        self.p.refresh_from_db()
        self.assertEqual(self.p.status, "VIEWED")
        self.anon.get(self.public(self.token))
        self.assertEqual(self.p.status_changes.filter(to_status="VIEWED").count(), 1)
        link = ProposalAccessLink.objects.get()
        self.assertEqual(link.view_count, 2)
        self.assertEqual(AuditLog.objects.filter(changes__event="viewed").count(), 1)

    def test_preview_matches_client_document(self):
        preview = self.api.get(self.url(self.p, "preview/")).json()
        public = self.anon.get(self.public(self.token)).json()["document"]
        self.assertEqual(preview, public)

    def test_invalid_tokens(self):
        for t in ("nope", "x" * 300, self.token[:-1] + ("A" if self.token[-1] != "A" else "B")):
            res = self.anon.get(self.public(t))
            self.assertEqual(res.status_code, 404, t)
        ProposalAccessLink.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.anon.get(self.public(self.token)).status_code, 404)

    def test_public_pdf(self):
        res = self.anon.get(self.public(self.token, "pdf/"))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Content-Type"], "application/pdf")
        self.assertIn("attachment", res["Content-Disposition"])
        self.assertTrue(b"".join(res.streaming_content).startswith(b"%PDF"))
        self.assertEqual(self.anon.get(self.public("bad-token", "pdf/")).status_code, 404)
        # Staff PDF endpoint is not public.
        self.assertEqual(self.anon.get(self.url(self.p, "pdf/")).status_code, 403)
        c = APIClient()
        c.force_authenticate(self.client_user)
        self.assertEqual(c.get(self.url(self.p, "pdf/")).status_code, 403)

    def respond(self, **kw):
        data = {"decision": "ACCEPTED", "name": "Ada Lovelace", "email": "ada@engines.test", "acknowledged": True, "comment": "Great"}
        data.update(kw)
        return self.anon.post(self.public(self.token, "respond/"), data, format="json")

    @override_settings(**EMAIL_ON)
    def test_accept(self):
        before = (ClientOrganization.objects.count(), User.objects.count(), ClientMembership.objects.count(),
                  ClientInvitation.objects.count(), ClientProject.objects.count())
        self.assertEqual(self.respond(acknowledged=False).status_code, 400)
        with self.captureOnCommitCallbacks(execute=True):
            res = self.respond()
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["state"]["response"]["decision"], "ACCEPTED")
        self.assertFalse(res.json()["state"]["can_respond"])
        self.p.refresh_from_db()
        r = ProposalResponse.objects.get()
        self.assertEqual((self.p.status, r.version, r.acknowledged), ("ACCEPTED", self.p.current_version, True))
        self.assertIn("not a digital signature", r.acknowledgement_text)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, LeadStatus.WON)
        self.assertIsNotNone(self.lead.won_at)
        self.assertTrue(self.lead.activities.filter(summary__contains="accepted by Ada Lovelace").exists())
        staff_mail = [m for m in mail.outbox if "Proposal accepted" in m.subject]
        # One message per recipient, so delivery and bounces are tracked per address.
        self.assertEqual(len(staff_mail), 3)
        self.assertEqual({m.to[0] for m in staff_mail}, {"admin@example.com", "admin2@example.com", "team@example.com"})
        self.assertIn("Nothing was created automatically", staff_mail[0].body)
        # Business rule: no account, organization, invitation or project is created.
        self.assertEqual(before, (ClientOrganization.objects.count(), User.objects.count(), ClientMembership.objects.count(),
                                  ClientInvitation.objects.count(), ClientProject.objects.count()))
        self.assertEqual(self.respond(decision="REJECTED").status_code, 400)  # duplicate / conflicting
        self.assertEqual(ProposalResponse.objects.count(), 1)
        self.assertEqual(self.api.post(self.url(self.p, "revise/"), {"reason": "x"}, format="json").status_code, 400)  # accepted is final

    def test_reject_does_not_mark_lead_lost(self):
        res = self.respond(decision="REJECTED", acknowledged=False, comment="Too expensive")
        self.assertEqual(res.status_code, 201)
        self.p.refresh_from_db()
        self.assertEqual(self.p.status, "REJECTED")
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, LeadStatus.PROPOSAL_SENT)
        self.assertEqual(ProposalResponse.objects.get().comment, "Too expensive")
        # A revision does not inherit the response, and the old link cannot respond.
        self.api.post(self.url(self.p, "revise/"), {"reason": "Lower price"}, format="json")
        self.p.refresh_from_db()
        self.assertFalse(hasattr(self.p.current_version, "response") and ProposalResponse.objects.filter(version=self.p.current_version).exists())
        self.assertEqual(self.respond().status_code, 404)

    def test_expired_proposal_cannot_be_accepted(self):
        ProposalVersion.objects.filter(pk=self.p.current_version_id).update(valid_until=business_today() - timedelta(days=1))
        res = self.anon.get(self.public(self.token))
        self.assertEqual(res.status_code, 200)
        self.assertEqual((res.json()["state"]["can_respond"], res.json()["state"]["reason"]), (False, "expired"))
        self.p.refresh_from_db()
        self.assertEqual(self.p.status, "EXPIRED")
        self.assertEqual(self.respond().status_code, 400)
        self.assertFalse(ProposalResponse.objects.exists())

    def test_expire_command(self):
        ProposalVersion.objects.filter(pk=self.p.current_version_id).update(valid_until=business_today() - timedelta(days=1))
        out = io.StringIO()
        call_command("expire_proposals", stdout=out)
        self.assertIn("1 proposal(s) expired", out.getvalue())
        self.p.refresh_from_db()
        self.assertEqual(self.p.status, "EXPIRED")
        self.assertTrue(AuditLog.objects.filter(changes__event="expired").exists())

    @override_settings(**EMAIL_ON)
    def test_client_comment(self):
        with self.captureOnCommitCallbacks(execute=True):
            res = self.anon.post(self.public(self.token, "comments/"), {"name": "Ada", "email": "ada@engines.test", "message": "Can phase 2 start earlier?"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertTrue(self.lead.activities.filter(summary__startswith="Client comment").exists())
        self.assertTrue(any("Client comment" in m.subject for m in mail.outbox))
        detail = self.api.get(self.url(self.p)).json()
        self.assertEqual(detail["comments"][0]["message"], "Can phase 2 start earlier?")
        self.p.refresh_from_db()
        self.assertEqual(self.p.status, "SENT")  # a comment is not a decision

    def test_response_rate_limited(self):
        with mock.patch.dict(ProposalResponseThrottle.THROTTLE_RATES, {"proposal_response": "2/hour"}):
            codes = [self.anon.post(self.public(self.token, "comments/"), {"name": "Ada", "email": "a@b.test", "message": "hi"}, format="json").status_code
                     for _ in range(3)]
        self.assertEqual(codes, [201, 201, 429])


class AdminSupportTests(ProposalBase):
    def test_permissions(self):
        p = self.create()
        c = APIClient()
        for user in (None, self.editor, self.client_user):
            c.force_authenticate(user)
            for method, url in (("get", "/api/v1/admin/proposals/proposals/"), ("get", self.url(p)), ("get", self.url(p, "preview/")),
                                ("put", self.url(p, "draft/")), ("post", self.url(p, "send/")), ("get", "/api/v1/admin/proposals/templates/"),
                                ("post", "/api/v1/admin/proposals/taxes/"), ("patch", "/api/v1/admin/proposals/settings/"),
                                ("get", "/api/v1/admin/proposals/overview/")):
                self.assertEqual(getattr(c, method)(url, {}, format="json").status_code, 403, (user, method, url))

    def test_templates(self):
        res = self.api.post("/api/v1/admin/proposals/templates/", {"name": "Mobile app", "service_type": "mobile", "content": {
            "scope_of_work": "Build an app", "line_items": [{"name": "Build", "quantity": "1", "unit_price": "5000"}]}}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        tid = res.json()["id"]
        self.assertEqual(self.api.post("/api/v1/admin/proposals/templates/", {"name": "Bad", "content": {"line_items": [{"name": "X", "quantity": "-1", "unit_price": "1"}]}}, format="json").status_code, 400)
        dup = self.api.post(f"/api/v1/admin/proposals/templates/{tid}/duplicate/").json()
        self.assertEqual((dup["name"], dup["is_active"]), ("Mobile app (copy)", False))
        self.assertEqual(self.api.patch(f"/api/v1/admin/proposals/templates/{tid}/", {"is_active": False}, format="json").status_code, 200)
        self.assertNotIn(tid, [t["id"] for t in self.api.get("/api/v1/admin/proposals/options/").json()["templates"]])
        p = self.create()
        self.save(p)
        saved = self.api.post(self.url(p, "save-as-template/"), {"name": "From Ada"}, format="json")
        self.assertEqual(saved.status_code, 201)
        self.assertEqual(len(saved.json()["content"]["line_items"]), 2)

    def test_taxes_and_settings(self):
        res = self.api.post("/api/v1/admin/proposals/taxes/", {"name": "VAT", "rate": "20", "description": "UK VAT"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(self.api.post("/api/v1/admin/proposals/taxes/", {"name": "Bad", "rate": "120"}, format="json").status_code, 400)
        self.assertEqual(self.api.delete(f"/api/v1/admin/proposals/taxes/{res.json()['id']}/").status_code, 405)
        self.assertEqual(self.api.patch("/api/v1/admin/proposals/settings/", {"default_currency": "usd"}, format="json").json()["default_currency"], "USD")
        self.assertEqual(self.api.patch("/api/v1/admin/proposals/settings/", {"default_currency": "dollars"}, format="json").status_code, 400)
        self.assertEqual(self.api.patch("/api/v1/admin/proposals/settings/", {"link_expiry_days": 0}, format="json").status_code, 400)

    def test_list_filters_and_overview(self):
        p1 = self.create()
        self.send(p1)
        p2 = self.create(title="Second")
        rows = self.api.get("/api/v1/admin/proposals/proposals/", {"status": "SENT"}).json()["results"]
        self.assertEqual([r["id"] for r in rows], [p1.pk])
        self.assertEqual(rows[0]["total"], "138065.31")
        self.assertEqual(self.api.get("/api/v1/admin/proposals/proposals/", {"search": "Second"}).json()["results"][0]["id"], p2.pk)
        self.assertEqual(self.api.get("/api/v1/admin/proposals/proposals/", {"lead": self.lead.pk}).json()["count"], 2)
        ov = self.api.get("/api/v1/admin/proposals/overview/").json()
        self.assertEqual(ov["total"], 2)
        self.assertEqual(ov["value_by_currency"], {"INR": {"quoted": "138065.31", "accepted": "0.00"}})
