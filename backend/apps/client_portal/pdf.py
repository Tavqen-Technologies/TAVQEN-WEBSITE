"""Invoice PDF (ReportLab), rendered on demand from the saved invoice.

Contains only client-facing data: never internal notes or payment notes. Totals
are the stored Decimal values computed on the server. Shares the brand
helpers of the proposal PDF so both documents look the same.
"""

from __future__ import annotations

import io

from django.conf import settings
from django.utils import timezone
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from apps.proposals.pdf import (
    CELL,
    CELL_B,
    CELL_R,
    CELL_RB,
    CYAN,
    EYEBROW,
    H1,
    H2,
    HEAD,
    HEAD_R,
    MUTED,
    SMALL,
    LogoFlowable,
    _grid,
    _NumberedCanvas,
    _p,
    _paras,
    fmt_date,
    fmt_money,
)


def render_invoice(invoice) -> bytes:
    from apps.cms.models import SiteSettings

    site = SiteSettings.load()
    org = invoice.organization
    cur = invoice.currency
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=20 * mm,
        title=f"Invoice {invoice.invoice_number}", author=site.site_name or "Tavqen Technology", subject="Invoice",
        creator=site.site_name or "Tavqen Technology",
    )
    width = doc.width
    story: list = []

    company = [site.site_name or "Tavqen Technology"]
    company += [v for v in (site.contact_email, site.phone) if v]
    if site.address:
        company += site.address.splitlines()
    company.append(settings.SITE_URL.replace("https://", "").replace("http://", ""))
    header = Table([[LogoFlowable(48 * mm), _p("\n".join(company), ParagraphStyle("co", parent=SMALL, alignment=TA_RIGHT))]],
                   colWidths=[width * 0.5, width * 0.5])
    header.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
    rule = Table([[""]], colWidths=[width], rowHeights=[1.6])
    rule.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), CYAN)]))
    story += [header, Spacer(1, 6), rule, Spacer(1, 14)]

    status = "CANCELLED" if invoice.status == invoice.Status.CANCELLED else ("PAID" if invoice.status == invoice.Status.PAID else "INVOICE")
    story += [_p(status, EYEBROW), Spacer(1, 3), _p(f"Invoice {invoice.invoice_number}", H1), Spacer(1, 6)]

    bill_to = [org.organization_name]
    if org.billing_address:
        bill_to += org.billing_address.splitlines()
    if org.country:
        bill_to.append(org.country)
    meta = Table(
        [
            [_p("Billed to", MUTED), _p("Invoice date", MUTED), _p("Due date", MUTED), _p("Project", MUTED)],
            [_p("\n".join(bill_to), CELL_B), _p(fmt_date(invoice.issue_date), CELL_B), _p(fmt_date(invoice.due_date), CELL_B),
             _p(invoice.project.project_name if invoice.project_id else "-", CELL_B)],
        ],
        colWidths=[width * 0.37, width * 0.18, width * 0.18, width * 0.27],
    )
    meta.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
    story += [meta, Spacer(1, 14)]

    rows = [[Paragraph("Description", HEAD), Paragraph("Amount", HEAD_R)],
            [_p(invoice.description or f"Services - {invoice.project.project_name if invoice.project_id else org.organization_name}", CELL),
             _p(fmt_money(invoice.subtotal, cur), CELL_R)]]
    story.append(_grid(rows, [width * 0.72, width * 0.28]))
    paid = invoice.amount_paid
    totals = [
        [_p("Subtotal", CELL), _p(fmt_money(invoice.subtotal, cur), CELL_R)],
        [_p("Tax", CELL), _p(fmt_money(invoice.tax_amount, cur), CELL_R)],
        [_p("Total", CELL_B), _p(fmt_money(invoice.total_amount, cur), CELL_RB)],
        [_p("Paid", CELL), _p(fmt_money(paid, cur), CELL_R)],
        [_p("Balance due", CELL_B), _p(fmt_money(invoice.balance_due, cur), CELL_RB)],
    ]
    tt = Table(totals, colWidths=[width * 0.22, width * 0.28], hAlign="RIGHT")
    tt.setStyle(TableStyle([("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]))
    story += [Spacer(1, 8), tt]

    payments = list(invoice.payments.all().order_by("payment_date", "created_at"))
    if payments:
        story.append(_p("Payments received", H2))
        prow = [[Paragraph("Date", HEAD), Paragraph("Method", HEAD), Paragraph("Reference", HEAD), Paragraph("Amount", HEAD_R)]]
        prow += [[_p(fmt_date(p.payment_date), CELL), _p(p.get_payment_method_display(), CELL), _p(p.transaction_reference or "-", CELL),
                  _p(fmt_money(p.amount, cur), CELL_R)] for p in payments]
        story.append(_grid(prow, [width * 0.2, width * 0.25, width * 0.3, width * 0.25]))

    if invoice.payment_instructions and invoice.balance_due > 0 and invoice.status != invoice.Status.CANCELLED:
        story.append(_p("How to pay", H2))
        story += _paras(invoice.payment_instructions, SMALL)

    canvas_cls = type("InvoiceCanvas", (_NumberedCanvas,), {
        "footer_left": f"{site.site_name or 'Tavqen Technology'} · Invoice {invoice.invoice_number} · generated {timezone.localdate():%d %b %Y}",
        "draft": False,
    })
    doc.build(story, canvasmaker=canvas_cls)
    return buf.getvalue()


def pdf_response(invoice):
    from django.http import HttpResponse

    response = HttpResponse(render_invoice(invoice), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="invoice-{invoice.invoice_number}.pdf"'
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response
