"""Proposal document tests: optional sections, optional / recurring / discounted
items, the PDF layout and the proposal email (attachment, delivery tracking)."""

from __future__ import annotations

import base64
import os
import re
import zlib
from decimal import Decimal

from django.core import mail
from django.test import SimpleTestCase, override_settings
from rest_framework.exceptions import ValidationError

from apps.mailer.models import EmailStatus, OutboundEmail

from . import pricing
from .models import ProposalSettings
from .outline import EXTRA_SECTIONS, OUTLINE, document_outline
from .pdf import fmt_money, render_version
from .tests import EMAIL_ON, ProposalBase

D = Decimal

RICH = {
    "title": "Customer portal and mobile app for Analytical Engines",
    "sections": {
        "executive_summary": "Analytical Engines needs one place where customers can order, track and pay.\n\nWe propose a web portal and a companion mobile app, delivered in four milestones.",
        "client_understanding": "Orders arrive by phone and email today, which causes delays and errors.",
        "objectives": "- Cut order handling time by half\n- Give customers live order status\n- Take payments online",
        "proposed_solution": "A responsive customer portal, an Android and iOS app sharing one API, and an operations dashboard.",
        "features": "- Customer accounts and roles\n- Catalogue and ordering\n- Order tracking with notifications\n- Online payments\n- Admin dashboard and reports",
        "design_approach": "Wireframes for the key journeys, then a visual design system with two review rounds.",
        "team": "- Project lead: single point of contact\n- UI/UX designer\n- Two full-stack engineers\n- QA engineer",
        "third_party_costs": "Hosting, the payment gateway's transaction fees, SMS charges and app-store accounts are billed to the client directly by those providers.",
        "dependencies": "- Product catalogue data in spreadsheet form\n- Access to the payment gateway account",
        "out_of_scope": "- Data migration from legacy systems\n- Marketing website content\n- Integrations not listed in this proposal",
        "change_requests": "Requests outside the agreed scope are estimated and start only after written approval of the estimate.",
        "quality_assurance": "Functional testing on current Chrome, Safari, Firefox and Edge and on current Android and iOS versions, followed by client acceptance testing.",
        "deployment_handover": "We deploy to the client's cloud account and hand over source code, credentials and an operations guide.",
        "support": "30 days of launch support are included. Ongoing support is offered as the monthly plan listed under recurring charges.",
        "warranty": "Defects against the agreed scope reported within 60 days of launch are corrected at no charge.",
        "intellectual_property": "On full payment the client owns the custom deliverables. Our pre-existing tools and open-source components remain under their own licences.",
        "confidentiality": "Both parties keep the other's confidential information private. Personal data is processed only to deliver the project.",
        "next_steps": "- Accept the proposal online\n- We confirm the engagement and send the advance invoice\n- Kickoff workshop within one week",
    },
    "technical_approach": "React and React Native clients on a Django REST API with PostgreSQL, deployed on AWS.",
    "assumptions": "The client provides timely feedback within three working days.",
    "client_responsibilities": "Provide content, brand assets and a decision maker for approvals.",
    "timeline_summary": "About 14 weeks from kickoff to launch.",
    "payment_terms": "Invoices are payable within 7 days.",
    "terms_and_conditions": "Work is carried out under the master services agreement between the parties.",
    "line_items": [
        {"name": "Discovery and UX design", "description": "Workshops, wireframes, visual design system", "quantity": "1", "unit": "phase", "unit_price": "180000", "category": "DESIGN"},
        {"name": "Portal and API development", "quantity": "40", "unit": "day", "unit_price": "12000", "category": "DEVELOPMENT", "discount_percent": "5"},
        {"name": "Mobile app (Android and iOS)", "quantity": "30", "unit": "day", "unit_price": "12000", "category": "DEVELOPMENT"},
        {"name": "Support and maintenance plan", "description": "Monitoring, updates and up to 8 hours of changes", "quantity": "1", "unit": "month", "unit_price": "25000", "category": "MAINTENANCE", "billing": "MONTHLY"},
        {"name": "Analytics dashboard add-on", "quantity": "1", "unit": "module", "unit_price": "90000", "is_optional": True},
    ],
    "deliverables": [{"title": "Customer portal", "description": "Responsive web application", "quantity": "1"},
                     {"title": "Mobile apps", "description": "Published to both stores", "quantity": "2 platforms"},
                     {"title": "Operations guide", "quantity": "1 document"}],
    "phases": [{"name": "Discovery and design", "duration": "3 weeks", "sequence": "Weeks 1-3", "description": "Workshops, wireframes and approved designs."},
               {"name": "Core build", "duration": "6 weeks", "sequence": "Weeks 4-9", "description": "Portal, API and admin dashboard."},
               {"name": "Mobile apps", "duration": "3 weeks", "sequence": "Weeks 10-12", "description": "Android and iOS apps."},
               {"name": "Testing and launch", "duration": "2 weeks", "sequence": "Weeks 13-14", "description": "Acceptance testing, deployment, handover."}],
    "payment_schedule": [{"description": "Advance", "percentage": "30", "due_condition": "On acceptance"},
                         {"description": "Design approval", "percentage": "20", "due_condition": "End of milestone 1"},
                         {"description": "Core build", "percentage": "30", "due_condition": "End of milestone 2"},
                         {"description": "Launch", "percentage": "20", "due_condition": "On go-live"}],
}


def pdf_text(data: bytes) -> str:
    """Text drawn in a ReportLab PDF (streams are ASCII85 + Flate encoded)."""
    out = []
    for stream in re.findall(rb"stream\r?\n(.*?)endstream", data, re.S):
        try:
            stream = zlib.decompress(base64.a85decode(stream.strip().removesuffix(b"~>"), adobe=False))
        except (ValueError, zlib.error):
            continue
        out += [m.decode("latin-1") for m in re.findall(rb"\(((?:\\.|[^\\()])*)\)\s*Tj", stream)]
    return " ".join(out).replace("\\(", "(").replace("\\)", ")")


class MoneyFormatTests(SimpleTestCase):
    def test_indian_grouping_for_inr_only(self):
        self.assertEqual(fmt_money(D("1234567.5"), "INR"), "INR 12,34,567.50")
        self.assertEqual(fmt_money(D("999"), "INR"), "INR 999.00")
        self.assertEqual(fmt_money(D("100000"), "INR"), "INR 1,00,000.00")
        self.assertEqual(fmt_money(D("1234567.5"), "USD"), "USD 1,234,567.50")


class ItemPricingTests(SimpleTestCase):
    def calc(self, items):
        return pricing.calculate(items=items, discount_type="NONE", discount_value=D("0"), taxes=[pricing.TaxLine("GST", D("18"))], schedule=[])

    def test_optional_and_recurring_items_never_enter_the_total(self):
        t = self.calc([
            pricing.Item(D("1"), D("1000")),
            pricing.Item(D("2"), D("500"), is_optional=True),
            pricing.Item(D("1"), D("300"), billing="MONTHLY"),
            pricing.Item(D("1"), D("200"), billing="MONTHLY"),
            pricing.Item(D("1"), D("900"), billing="YEARLY"),
            pricing.Item(D("1"), D("50"), billing="MONTHLY", is_optional=True),
        ])
        self.assertEqual((t.subtotal, t.tax_total, t.total), (D("1000.00"), D("180.00"), D("1180.00")))
        self.assertEqual(t.optional_total, D("1000.00"))
        self.assertEqual(t.recurring, {"MONTHLY": D("500.00"), "YEARLY": D("900.00")})
        self.assertEqual(t.line_totals[1], D("1000.00"))  # still priced, just not counted

    def test_line_discount_is_rounded_per_line(self):
        t = self.calc([pricing.Item(D("3"), D("33.33"), discount_percent=D("12.5"))])  # 99.99 - 12.50 = 87.49
        self.assertEqual(t.line_totals, [D("87.49")])
        self.assertEqual(t.subtotal, D("87.49"))
        with self.assertRaises(ValidationError):
            self.calc([pricing.Item(D("1"), D("10"), discount_percent=D("100.01"))])


class OutlineTests(SimpleTestCase):
    def test_outline_keys_are_unique_and_cover_the_required_sections(self):
        keys = [k for k, *_ in OUTLINE]
        self.assertEqual(len(keys), len(set(keys)))
        for needed in ["executive_summary", "objectives", "out_of_scope", "change_requests", "warranty", "intellectual_property",
                       "confidentiality", "quality_assurance", "deployment_handover", "support", "third_party_costs", "next_steps"]:
            self.assertIn(needed, EXTRA_SECTIONS)


@override_settings(**EMAIL_ON)
class DocumentTests(ProposalBase):
    def rich(self):
        p = self.create()
        res = self.save(p, **RICH)
        self.assertEqual(res.status_code, 200, res.content)
        p.refresh_from_db()
        return p, res.json()

    def test_sections_are_saved_ordered_and_only_when_filled(self):
        p = self.create()
        res = self.save(p, sections={"out_of_scope": "No data migration.", "executive_summary": "Summary.", "warranty": "   "})
        self.assertEqual(res.status_code, 200, res.content)
        v = p.versions.get()
        self.assertEqual(list(v.sections), ["executive_summary", "out_of_scope"])  # outline order, blank dropped
        titles = [b["title"] for b in document_outline(v)]
        self.assertEqual(titles[0], "Executive summary")
        self.assertLess(titles.index("Investment"), titles.index("Out of scope"))
        self.assertNotIn("Warranty and defect correction", titles)
        bad = self.save(p, sections={"internal_notes": "x"})
        self.assertEqual(bad.status_code, 400)

    def test_totals_exclude_optional_and_recurring_items(self):
        p, data = self.rich()
        pr = data["current_version"]["pricing"]
        # 180000 + (480000 - 5%) + 360000 = 996000 ; 10% discount ; 18% GST
        self.assertEqual(pr["subtotal"], "996000.00")
        self.assertEqual(pr["total"], "1057752.00")
        self.assertEqual([i["name"] for i in pr["line_items"]], ["Discovery and UX design", "Portal and API development", "Mobile app (Android and iOS)"])
        self.assertEqual(pr["recurring_totals"], [{"billing": "MONTHLY", "label": "Per month", "amount": "25000.00"}])
        self.assertEqual([i["name"] for i in pr["optional_items"]], ["Analytics dashboard add-on"])
        self.assertTrue(data["current_version"]["schedule"]["balanced"])
        self.assertEqual(sum(D(s["amount"]) for s in pr["payment_schedule"]), D("1057752.00"))

    def test_client_document_follows_the_outline_and_hides_internal_data(self):
        p, _ = self.rich()
        self.api.patch(self.url(p), {"internal_notes": "margin is 40 percent"}, format="json")
        doc = self.api.get(self.url(p, "preview/")).json()
        self.assertEqual(doc["outline"][0]["key"], "executive_summary")
        self.assertEqual(doc["outline"][-1]["key"], "next_steps")
        self.assertNotIn("margin is 40 percent", str(doc))

    def test_retainer_only_proposal_can_be_reviewed(self):
        p = self.create()
        res = self.save(p, payment_schedule=[], discount_type="NONE", line_items=[
            {"name": "Support plan", "quantity": "1", "unit": "month", "unit_price": "25000", "billing": "MONTHLY"}])
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["readiness"], [])
        only_optional = self.save(p, payment_schedule=[], discount_type="NONE", line_items=[
            {"name": "Maybe", "quantity": "1", "unit_price": "100", "is_optional": True}])
        self.assertTrue(any("greater than zero" in m for m in only_optional.json()["readiness"]))

    def test_pdf_has_cover_sections_and_all_price_groups(self):
        p, _ = self.rich()
        cfg = ProposalSettings.load()
        cfg.company_legal_name, cfg.company_tax_id, cfg.tax_note = "Example Registered Name", "TAX-ID-TEST-0000", "Tax is charged at the rate in force on the invoice date."
        cfg.save()
        pdf = render_version(p.current_version, draft=True)
        out = os.environ.get("TAVQEN_PDF_OUT")
        if out:  # manual visual check: TAVQEN_PDF_OUT=C:/path/sample.pdf manage.py test apps.proposals.test_document
            with open(out, "wb") as fh:
                fh.write(pdf)
        self.assertTrue(pdf.startswith(b"%PDF"))
        pages = len(re.findall(rb"/Type\s*/Page\b", pdf))
        self.assertGreaterEqual(pages, 5)
        text = pdf_text(pdf)
        for needle in ["PROPOSAL NO.", "PREPARED FOR", "INR 10,57,752.00", "Recurring charges", "Optional items", "TAX-ID-TEST-0000", "Example Registered Name",
                       "Page 2 of", "DRAFT PREVIEW", "not a digital signature"]:
            self.assertIn(needle, text, needle)
        self.assertNotIn("Page 1 of", text)  # the cover has no running footer

    def test_pdf_survives_awkward_content(self):
        p = self.create()
        long_word = "Supercalifragilistic" * 12
        res = self.save(
            p, title="Plattform für Kundenservice – Phase ₹ 2 " + "long title " * 14,
            project_description=f"<script>alert(1)</script> & {long_word}\n\n" + "Paragraph. " * 900,
            sections={"objectives": "- ✓ first\n- second with <b>markup</b>\n\n" + "\n".join(f"- point {i}" for i in range(120))},
            line_items=[{"name": f"Item {i} {long_word[:60]}", "description": "d " * 80, "quantity": "1", "unit": "unit-with-long-name", "unit_price": "99999999.99"}
                        for i in range(45)],
            phases=[{"name": f"Phase {i} with a rather long milestone name", "duration": "2 weeks", "sequence": f"Week {i}"} for i in range(1, 8)],
            payment_schedule=[], discount_type="NONE",
        )
        self.assertEqual(res.status_code, 200, res.content)
        p.refresh_from_db()
        pdf = render_version(p.current_version, draft=True)
        self.assertTrue(pdf.startswith(b"%PDF"))
        self.assertIn("<script>alert(1)", pdf_text(pdf).replace(" ", ""))  # shown as literal text, never parsed as markup
        self.assertGreater(len(re.findall(rb"/Type\s*/Page\b", pdf)), 6)

    def test_email_attaches_the_stored_pdf_and_is_logged(self):
        p = self.create()
        delivery = self.send(p)
        self.assertTrue(delivery["delivery"]["emailed"])
        self.assertTrue(delivery["delivery"]["attached_pdf"])
        msg = next(m for m in mail.outbox if m.subject.startswith("Proposal PRO-"))
        self.assertEqual(msg.to, ["ada@engines.test"])
        name, content, mime = msg.attachments[0]
        self.assertEqual((name, mime), (f"{p.proposal_number}-v1.pdf", "application/pdf"))
        v = p.versions.get()
        with v.pdf_file.open("rb") as fh:
            self.assertEqual(content, fh.read())  # exactly the stored, hashed file
        self.assertIn("/proposal/", msg.body)
        self.assertIn("Valid until", msg.body)
        self.assertNotIn("internal", msg.body.lower())
        log = OutboundEmail.objects.get(kind="proposal")
        self.assertEqual((log.status, log.has_attachment, log.related_type), (EmailStatus.ACCEPTED, True, "proposals.proposalaccesslink"))
        link = delivery["links"][0]
        self.assertEqual(link["email"]["status"], "accepted")

    def test_attachment_can_be_switched_off_or_skipped_when_too_large(self):
        cfg = ProposalSettings.load()
        cfg.attach_pdf = False
        cfg.save()
        self.send(self.create())
        self.assertEqual(next(m for m in mail.outbox if m.subject.startswith("Proposal PRO-")).attachments, [])
        cfg.attach_pdf = True
        cfg.save()
        mail.outbox.clear()
        with self.settings(EMAIL_MAX_ATTACHMENT_BYTES=100):
            delivery = self.send(self.create())
        self.assertTrue(delivery["delivery"]["emailed"])  # still sent, by link only
        self.assertFalse(delivery["delivery"]["attached_pdf"])

    def test_bounce_is_shown_on_the_link(self):
        from apps.mailer import events

        p = self.create()
        self.send(p)
        log = OutboundEmail.objects.get(kind="proposal")
        OutboundEmail.objects.filter(pk=log.pk).update(provider_message_id="ses-xyz")
        events.handle_ses_event({"eventType": "Bounce", "mail": {"messageId": "ses-xyz"},
                                 "bounce": {"bounceType": "Permanent", "bouncedRecipients": [{"emailAddress": "ada@engines.test"}]}}, "evt-1")
        detail = self.api.get(self.url(p)).json()
        self.assertEqual(detail["links"][0]["email"]["status"], "bounced")

    def test_old_versions_are_marked_superseded(self):
        p = self.create()
        self.send(p)
        res = self.api.post(self.url(p, "revise/"), {"reason": "Scope change"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        flags = {v["version_number"]: v["is_superseded"] for v in res.json()["versions"]}
        self.assertEqual(flags, {1: True, 2: False})

    def test_options_expose_sections_and_billing(self):
        data = self.api.get("/api/v1/admin/proposals/options/").json()
        self.assertEqual({o["value"] for o in data["billing_options"]}, {"ONE_TIME", "MONTHLY", "QUARTERLY", "YEARLY"})
        self.assertIn("executive_summary", [s["key"] for s in data["sections"]])
        self.assertIn("attach_pdf", data["settings"])

    def test_template_keeps_sections_and_item_flags(self):
        p, _ = self.rich()
        res = self.api.post(self.url(p, "save-as-template/"), {"name": "App build"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        content = res.json()["content"]
        self.assertIn("out_of_scope", content["sections"])
        self.assertTrue(content["line_items"][4]["is_optional"])
        self.assertEqual(content["line_items"][3]["billing"], "MONTHLY")
        p2 = self.create(template=res.json()["id"])
        v2 = p2.current_version
        self.assertIn("warranty", v2.sections)
        self.assertEqual(v2.total, D("1057752.00"))

