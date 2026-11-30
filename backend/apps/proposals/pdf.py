"""Proposal PDF rendering (ReportLab, pure Python - no system libraries).

The document is built only from one saved ``ProposalVersion`` (never from
unsaved form data) and contains no internal notes, CRM activity or staff
details. Sent versions are rendered once at send time and stored; drafts are
rendered on demand and marked "Draft preview".

Logo: the TQ mark is drawn from the official vector geometry
(website/public/brand/tavqen-logo-horizontal-on-light.svg) - same paths,
colours and proportions. The lockup's wordmark names Manrope with a system
font fallback (see brand/README.md); the PDF uses that fallback (Helvetica).

Fonts are the PDF standard Helvetica family, so characters outside the
Western European (WinAnsi) set - e.g. Devanagari or emoji - cannot be shown;
amounts are written with ISO currency codes ("INR 1,500.00").
"""

from __future__ import annotations

import io
import math
import re
from datetime import date
from xml.sax.saxutils import escape

from django.conf import settings
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import CondPageBreak, Flowable, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

INK = colors.HexColor("#17212B")
INK_2 = colors.HexColor("#52616D")
INK_3 = colors.HexColor("#66757F")
OCEAN = colors.HexColor("#1261A0")
CYAN = colors.HexColor("#00CFE8")
ICE = colors.HexColor("#EAF4F8")
MIST = colors.HexColor("#F4F8FA")
LINE = colors.HexColor("#E5EDF2")

# --- Logo -------------------------------------------------------------------

# Lockup (viewBox 0 0 560 120): group transform translate(0 -9.76) scale(0.13937).
MARK_PATHS = [
    ("#00CFE8", "M0 211L103.6 84Q115 70 133 70H795C740 150 680 211 605 211H467V728C390 700 327 640 327 556V211Z"),
    ("#00CFE8", "M231.5 240A410 410 0 0 0 736.1 870.1L635.1 769.1A276 276 0 0 1 280 417.4V252Q280 240 268 240Z"),
    ("#93A8BB", "M768.5 169.5A410 410 0 0 1 863.7 761.7L767.8 665.8A276 276 0 0 0 671 267Z"),
    ("#B3C3D1", "M500 611L595 516L1010 931H840Q820 931 806 917Z"),
]
_TOKEN = re.compile(r"[MLHVQCAZ]|-?\d*\.?\d+(?:e-?\d+)?", re.I)


def _arc(path, x1, y1, rx, ry, large, sweep, x2, y2):
    """SVG elliptical arc (no rotation) as cubic Béziers (SVG spec F.6.5)."""
    if (x1, y1) == (x2, y2):
        return
    x1p, y1p = (x1 - x2) / 2, (y1 - y2) / 2
    lam = (x1p ** 2) / (rx ** 2) + (y1p ** 2) / (ry ** 2)
    if lam > 1:
        rx, ry = rx * math.sqrt(lam), ry * math.sqrt(lam)
    num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
    den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
    coef = (-1 if large == sweep else 1) * math.sqrt(max(0.0, num / den))
    cxp, cyp = coef * rx * y1p / ry, -coef * ry * x1p / rx
    cx, cy = cxp + (x1 + x2) / 2, cyp + (y1 + y2) / 2

    def ang(ux, uy, vx, vy):
        a = math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
        return a

    t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
    dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
    if not sweep and dt > 0:
        dt -= 2 * math.pi
    elif sweep and dt < 0:
        dt += 2 * math.pi
    n = max(1, math.ceil(abs(dt) / (math.pi / 2)))
    d = dt / n
    k = 4 / 3 * math.tan(d / 4)
    for i in range(n):
        a1, a2 = t1 + i * d, t1 + (i + 1) * d
        p0 = (cx + rx * math.cos(a1), cy + ry * math.sin(a1))
        p3 = (cx + rx * math.cos(a2), cy + ry * math.sin(a2))
        c1 = (p0[0] - k * rx * math.sin(a1), p0[1] + k * ry * math.cos(a1))
        c2 = (p3[0] + k * rx * math.sin(a2), p3[1] - k * ry * math.cos(a2))
        path.curveTo(*c1, *c2, *p3)


def _svg_path(canv, d: str):
    tokens = _TOKEN.findall(d)
    p = canv.beginPath()
    i, cmd, cur, start = 0, None, (0.0, 0.0), (0.0, 0.0)

    def num():
        nonlocal i
        v = float(tokens[i])
        i += 1
        return v

    while i < len(tokens):
        if tokens[i].isalpha():
            cmd = tokens[i].upper()
            i += 1
        if cmd == "M":
            cur = start = (num(), num())
            p.moveTo(*cur)
            cmd = "L"
        elif cmd == "L":
            cur = (num(), num())
            p.lineTo(*cur)
        elif cmd == "H":
            cur = (num(), cur[1])
            p.lineTo(*cur)
        elif cmd == "V":
            cur = (cur[0], num())
            p.lineTo(*cur)
        elif cmd == "C":
            x1, y1, x2, y2, x, y = (num() for _ in range(6))
            p.curveTo(x1, y1, x2, y2, x, y)
            cur = (x, y)
        elif cmd == "Q":
            qx, qy, x, y = (num() for _ in range(4))
            c1 = (cur[0] + 2 / 3 * (qx - cur[0]), cur[1] + 2 / 3 * (qy - cur[1]))
            c2 = (x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y))
            p.curveTo(*c1, *c2, x, y)
            cur = (x, y)
        elif cmd == "A":
            rx, ry, _rot, large, sweep, x, y = (num() for _ in range(7))
            _arc(p, cur[0], cur[1], rx, ry, int(large), int(sweep), x, y)
            cur = (x, y)
        elif cmd == "Z":
            p.close()
            cur = start
        else:  # pragma: no cover - unknown command
            raise ValueError(f"Unsupported SVG path command {cmd}")
    return p


def draw_logo(canv, x: float, top: float, width: float) -> float:
    """Draw the horizontal lockup with its top-left at (x, top). Returns its height."""
    s = width / 560.0
    canv.saveState()
    canv.translate(x, top)
    canv.scale(s, -s)
    canv.translate(0, -9.76)
    canv.scale(0.13937, 0.13937)
    for fill, d in MARK_PATHS:
        canv.setFillColor(colors.HexColor(fill))
        canv.drawPath(_svg_path(canv, d), fill=1, stroke=0)
    canv.restoreState()
    for text, tx, ty, size, spacing, color in (("Tavqen", 166, 72, 74, -1.5, INK), ("TECHNOLOGY", 169, 114, 25, 7.5, OCEAN)):
        t = canv.beginText(x + tx * s, top - ty * s)
        t.setFont("Helvetica-Bold", size * s)
        t.setCharSpace(spacing * s)
        t.setFillColor(color)
        t.textOut(text)
        canv.drawText(t)
    return 120 * s


class LogoFlowable(Flowable):
    def __init__(self, width: float):
        super().__init__()
        self.width, self.height = width, width * 120 / 560

    def draw(self):
        draw_logo(self.canv, 0, self.height, self.width)


# --- Document ---------------------------------------------------------------

BASE = ParagraphStyle("base", fontName="Helvetica", fontSize=9.5, leading=14, textColor=INK, splitLongWords=1)
SMALL = ParagraphStyle("small", parent=BASE, fontSize=8.5, leading=12, textColor=INK_2)
MUTED = ParagraphStyle("muted", parent=SMALL, textColor=INK_3)
H1 = ParagraphStyle("h1", parent=BASE, fontName="Helvetica-Bold", fontSize=20, leading=25, spaceAfter=4)
H2 = ParagraphStyle("h2", parent=BASE, fontName="Helvetica-Bold", fontSize=12.5, leading=16, textColor=INK, spaceBefore=12, spaceAfter=6)
EYEBROW = ParagraphStyle("eyebrow", parent=BASE, fontName="Helvetica-Bold", fontSize=8, leading=10, textColor=OCEAN)
CELL = ParagraphStyle("cell", parent=BASE, fontSize=9, leading=12.5)
CELL_B = ParagraphStyle("cellb", parent=CELL, fontName="Helvetica-Bold")
CELL_R = ParagraphStyle("cellr", parent=CELL, alignment=TA_RIGHT)
CELL_RB = ParagraphStyle("cellrb", parent=CELL_R, fontName="Helvetica-Bold")
HEAD = ParagraphStyle("head", parent=CELL, fontName="Helvetica-Bold", fontSize=8, textColor=INK_2)
HEAD_R = ParagraphStyle("headr", parent=HEAD, alignment=TA_RIGHT)


def _p(text: str, style=BASE) -> Paragraph:
    return Paragraph(escape(text or "").replace("\n", "<br/>"), style)


def _paras(text: str, style=BASE) -> list:
    """Long text as one paragraph per blank-line block, so it can split across pages."""
    blocks = [b.strip() for b in re.split(r"\n\s*\n", text or "") if b.strip()]
    out = []
    for b in blocks:
        out += [_p(b, style), Spacer(1, 4)]
    return out


def fmt_money(amount, currency: str) -> str:
    return f"{currency} {amount:,.2f}"


def fmt_date(d: date | None) -> str:
    return d.strftime("%d %b %Y") if d else "-"


def _grid(rows, widths, header=True, align_right_from: int | None = None):
    t = Table(rows, colWidths=widths, repeatRows=1 if header else 0, splitInRow=1)
    style = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
    ]
    if header:
        style += [("BACKGROUND", (0, 0), (-1, 0), MIST), ("LINEBELOW", (0, 0), (-1, 0), 0.8, LINE)]
    t.setStyle(TableStyle(style))
    return t


class _NumberedCanvas(rl_canvas.Canvas):
    """Adds "Page x of y" and the running footer once the page count is known."""

    footer_left = ""
    draft = False

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._pages = []

    def showPage(self):
        self._pages.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total = len(self._pages)
        for state in self._pages:
            self.__dict__.update(state)
            self._decorate(total)
            super().showPage()
        super().save()

    def _decorate(self, total: int):
        w, _h = A4
        self.setStrokeColor(LINE)
        self.setLineWidth(0.6)
        self.line(18 * mm, 14 * mm, w - 18 * mm, 14 * mm)
        self.setFont("Helvetica", 7.5)
        self.setFillColor(INK_3)
        self.drawString(18 * mm, 9.5 * mm, self.footer_left)
        self.drawRightString(w - 18 * mm, 9.5 * mm, f"Page {self._pageNumber} of {total}")
        if self.draft:
            self.setFillColor(colors.HexColor("#B45309"))
            self.setFont("Helvetica-Bold", 7.5)
            self.drawCentredString(w / 2, 9.5 * mm, "DRAFT PREVIEW - NOT SENT")


def render_version(version, *, draft: bool = False) -> bytes:
    from apps.cms.models import SiteSettings

    site = SiteSettings.load()
    proposal = version.proposal
    cur = version.currency
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=20 * mm,
        title=f"{proposal.proposal_number} v{version.version_number} - {version.title}",
        author=site.site_name or "Tavqen Technology", subject="Proposal", creator=site.site_name or "Tavqen Technology",
    )
    width = doc.width
    story: list = []

    # Header: logo + company details (only what is configured in Site settings).
    company = [site.site_name or "Tavqen Technology"]
    company += [v for v in (site.contact_email, site.phone) if v]
    if site.address:
        company += site.address.splitlines()
    company.append(settings.SITE_URL.replace("https://", "").replace("http://", ""))
    header = Table(
        [[LogoFlowable(48 * mm), _p("\n".join(company), ParagraphStyle("co", parent=SMALL, alignment=TA_RIGHT))]],
        colWidths=[width * 0.5, width * 0.5],
    )
    header.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
    story += [header, Spacer(1, 6)]
    rule = Table([[""]], colWidths=[width], rowHeights=[1.6])
    rule.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), CYAN)]))
    story += [rule, Spacer(1, 14)]

    issued = version.sent_at.date() if version.sent_at else date.today()
    story += [_p("PROPOSAL", EYEBROW), Spacer(1, 3), _p(version.title, H1), Spacer(1, 6)]
    meta = [
        [_p("Proposal number", MUTED), _p("Version", MUTED), _p("Date", MUTED), _p("Valid until", MUTED)],
        [_p(proposal.proposal_number or "", CELL_B), _p(str(version.version_number), CELL_B), _p(fmt_date(issued), CELL_B), _p(fmt_date(version.valid_until), CELL_B)],
    ]
    mt = Table(meta, colWidths=[width / 4] * 4)
    mt.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), ICE), ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5), ("LEFTPADDING", (0, 0), (-1, -1), 8)]))
    story += [mt, Spacer(1, 12)]

    client_lines = [v for v in (version.client_name, version.client_company, version.client_email) if v]
    story += [_p("PREPARED FOR", EYEBROW), Spacer(1, 3), _p("\n".join(client_lines) or "-", BASE), Spacer(1, 4)]

    def section(title, text):
        if (text or "").strip():
            story.extend([CondPageBreak(30 * mm), _p(title, H2), *_paras(text)])

    section("Project overview", version.project_description)
    section("Scope of work", version.scope_of_work)

    deliverables = list(version.deliverables.all())
    if deliverables:
        rows = [[_p("#", HEAD), _p("Deliverable", HEAD), _p("Quantity / scope", HEAD)]]
        for i, d in enumerate(deliverables, 1):
            body = f"<b>{escape(d.title)}</b>" + (f"<br/>{escape(d.description).replace(chr(10), '<br/>')}" if d.description else "")
            rows.append([_p(str(i), CELL), Paragraph(body, CELL), _p(d.quantity or "-", CELL)])
        story += [CondPageBreak(30 * mm), _p("Deliverables", H2), _grid(rows, [10 * mm, width - 50 * mm, 40 * mm])]

    section("Technology and approach", version.technical_approach)

    phases = list(version.phases.all())
    if phases:
        rows = [[_p("Phase", HEAD), _p("Description", HEAD), _p("Timing", HEAD)]]
        for ph in phases:
            timing = " · ".join(v for v in (ph.sequence, ph.duration) if v) or "-"
            rows.append([_p(ph.name, CELL_B), _p(ph.description, CELL), _p(timing, CELL)])
        story += [CondPageBreak(30 * mm), _p("Project phases", H2), _grid(rows, [45 * mm, width - 85 * mm, 40 * mm])]
    section("Timeline", version.timeline_summary)
    section("Assumptions", version.assumptions)
    section("Client responsibilities", version.client_responsibilities)

    items = list(version.line_items.all())
    story += [CondPageBreak(45 * mm), _p("Pricing", H2)]
    rows = [[_p("Item", HEAD), _p("Qty", HEAD_R), _p("Unit", HEAD), _p("Unit price", HEAD_R), _p("Amount", HEAD_R)]]
    for it in items:
        body = f"<b>{escape(it.name)}</b>" + (f"<br/><font color='#52616D'>{escape(it.description).replace(chr(10), '<br/>')}</font>" if it.description else "")
        rows.append([Paragraph(body, CELL), _p(f"{it.quantity.normalize():f}", CELL_R), _p(it.unit or "-", CELL),
                     _p(fmt_money(it.unit_price, cur), CELL_R), _p(fmt_money(it.line_total, cur), CELL_R)])
    if not items:
        rows.append([_p("No priced items.", MUTED), "", "", "", ""])
    story.append(_grid(rows, [width - 112 * mm, 16 * mm, 20 * mm, 38 * mm, 38 * mm]))

    totals = [[_p("Subtotal", CELL), _p(fmt_money(version.subtotal, cur), CELL_R)]]
    if version.discount_amount:
        label = f"Discount ({version.discount_value.normalize():f}%)" if version.discount_type == "PERCENT" else "Discount"
        totals += [[_p(label, CELL), _p("- " + fmt_money(version.discount_amount, cur), CELL_R)],
                   [_p("Taxable amount", CELL), _p(fmt_money(version.taxable_amount, cur), CELL_R)]]
    for tx in version.taxes.all():
        totals.append([_p(f"{tx.name} ({tx.rate.normalize():f}%)", CELL), _p(fmt_money(tx.amount, cur), CELL_R)])
    totals.append([_p("Total", CELL_B), _p(fmt_money(version.total, cur), CELL_RB)])
    tt = Table(totals, colWidths=[50 * mm, 40 * mm], hAlign="RIGHT")
    tt.setStyle(TableStyle([
        ("LINEABOVE", (0, -1), (-1, -1), 1, INK), ("BACKGROUND", (0, -1), (-1, -1), ICE),
        ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story += [Spacer(1, 6), KeepTogether([tt])]

    schedule = list(version.payment_schedule.all())
    if schedule:
        rows = [[_p("Payment", HEAD), _p("Due", HEAD), _p("Share", HEAD_R), _p("Amount", HEAD_R)]]
        for s_ in schedule:
            share = f"{s_.percentage.normalize():f}%" if s_.percentage is not None else "-"
            rows.append([_p(s_.description, CELL), _p(s_.due_condition or "-", CELL), _p(share, CELL_R), _p(fmt_money(s_.amount, cur), CELL_R)])
        story += [CondPageBreak(35 * mm), _p("Payment schedule", H2), _grid(rows, [width - 104 * mm, 46 * mm, 20 * mm, 38 * mm])]
    section("Payment terms", version.payment_terms)
    section("Terms and conditions", version.terms_and_conditions)

    story += [CondPageBreak(30 * mm), _p("Validity and response", H2), _p(
        f"This proposal is valid until {fmt_date(version.valid_until)}. To accept or decline it, use the secure link "
        f"provided by {site.site_name or 'Tavqen Technology'}. An online acceptance is recorded as a business "
        "response; it is not a digital signature.", BASE)]

    # A per-render subclass (not class attributes) so concurrent renders never share footer text.
    canvas_cls = type("ProposalCanvas", (_NumberedCanvas,), {
        "footer_left": f"{site.site_name or 'Tavqen Technology'} · {proposal.proposal_number} · Version {version.version_number}",
        "draft": draft,
    })
    doc.build(story, canvasmaker=canvas_cls)
    return buf.getvalue()
