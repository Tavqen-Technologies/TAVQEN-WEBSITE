"""Proposal PDF rendering (ReportLab, pure Python - no system libraries).

The document is built only from one saved ``ProposalVersion`` (never from
unsaved form data) and contains no internal notes, CRM activity or staff
details. Sent versions are rendered once at send time and stored; drafts are
rendered on demand and marked "Draft preview".

Logo: the TQ mark is drawn from the official vector geometry
(website/public/brand/tavqen-logo-horizontal-on-light.svg) - same paths,
colours and proportions. The lockup's wordmark names Manrope with a system
font fallback (see brand/README.md); the PDF uses that fallback (Helvetica).

Layout: a full-bleed cover, an overview page (key figures, parties, contents),
then numbered sections in the order defined by apps.proposals.outline, with a
running header/footer and "Page x of y". Tables repeat their header row and
split across pages; headings are kept with the start of their content.

Fonts are the PDF standard Helvetica family, so characters outside the
Western European (Windows-1252) set - e.g. Devanagari or emoji - cannot be
shown and are replaced; amounts are written with ISO currency codes
("INR 1,50,000.00", Indian digit grouping for INR).
"""

from __future__ import annotations

import io
import math
import re
from datetime import date
from decimal import Decimal
from xml.sax.saxutils import escape

from django.conf import settings
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import (
    BaseDocTemplate,
    CondPageBreak,
    Flowable,
    Frame,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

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


def draw_logo(canv, x: float, top: float, width: float, *, dark: bool = False) -> float:
    """Draw the horizontal lockup with its top-left at (x, top). Returns its height.
    ``dark`` uses the on-dark colours (white wordmark, cyan descriptor)."""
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
    for text, tx, ty, size, spacing, color in (("Tavqen", 166, 72, 74, -1.5, colors.white if dark else INK), ("TECHNOLOGY", 169, 114, 25, 7.5, CYAN if dark else OCEAN)):
        t = canv.beginText(x + tx * s, top - ty * s)
        t.setFont("Helvetica-Bold", size * s)
        t.setCharSpace(spacing * s)
        t.setFillColor(color)
        t.textOut(text)
        t.setCharSpace(0)  # character spacing is graphics state: reset it for whatever is drawn next
        canv.drawText(t)
    return 120 * s


class LogoFlowable(Flowable):
    def __init__(self, width: float):
        super().__init__()
        self.width, self.height = width, width * 120 / 560

    def draw(self):
        draw_logo(self.canv, 0, self.height, self.width)


# --- Document ---------------------------------------------------------------

NAVY = colors.HexColor("#0B1B2B")
NAVY_2 = colors.HexColor("#12283D")
WHITE = colors.white
AMBER = colors.HexColor("#B45309")
MARGIN = 20 * mm
PAGE_W, PAGE_H = A4

BASE = ParagraphStyle("base", fontName="Helvetica", fontSize=9.8, leading=14.6, textColor=INK, splitLongWords=1)
SMALL = ParagraphStyle("small", parent=BASE, fontSize=8.5, leading=12, textColor=INK_2)
MUTED = ParagraphStyle("muted", parent=SMALL, textColor=INK_3)
BULLET = ParagraphStyle("bullet", parent=BASE, leftIndent=12, bulletIndent=1, bulletFontSize=9.8, spaceAfter=2)
H1 = ParagraphStyle("h1", parent=BASE, fontName="Helvetica-Bold", fontSize=20, leading=25, spaceAfter=4)
H2 = ParagraphStyle("h2", parent=BASE, fontName="Helvetica-Bold", fontSize=13.5, leading=17, textColor=INK, spaceBefore=12, spaceAfter=6)
H3 = ParagraphStyle("h3", parent=BASE, fontName="Helvetica-Bold", fontSize=10.5, leading=14, textColor=INK, spaceBefore=6, spaceAfter=4)
EYEBROW = ParagraphStyle("eyebrow", parent=BASE, fontName="Helvetica-Bold", fontSize=7.8, leading=10, textColor=OCEAN)
CELL = ParagraphStyle("cell", parent=BASE, fontSize=9, leading=12.5)
CELL_B = ParagraphStyle("cellb", parent=CELL, fontName="Helvetica-Bold")
CELL_R = ParagraphStyle("cellr", parent=CELL, alignment=TA_RIGHT)
CELL_RB = ParagraphStyle("cellrb", parent=CELL_R, fontName="Helvetica-Bold")
HEAD = ParagraphStyle("head", parent=CELL, fontName="Helvetica-Bold", fontSize=7.8, textColor=WHITE)
HEAD_R = ParagraphStyle("headr", parent=HEAD, alignment=TA_RIGHT)
TILE_K = ParagraphStyle("tilek", parent=BASE, fontName="Helvetica-Bold", fontSize=7.2, leading=9.5, textColor=OCEAN)
TILE_V = ParagraphStyle("tilev", parent=BASE, fontName="Helvetica-Bold", fontSize=10.5, leading=13.5, textColor=INK)
TILE_N = ParagraphStyle("tilen", parent=BASE, fontSize=7.8, leading=10, textColor=INK_3)
TOC = ParagraphStyle("toc", parent=BASE, fontSize=9.5, leading=15)
STEP_N = ParagraphStyle("stepn", parent=BASE, fontName="Helvetica-Bold", fontSize=8, leading=10, textColor=OCEAN)
STEP_T = ParagraphStyle("stept", parent=BASE, fontName="Helvetica-Bold", fontSize=8.8, leading=11.5)
STEP_D = ParagraphStyle("stepd", parent=BASE, fontSize=7.8, leading=10, textColor=INK_2)
COVER_EYEBROW = ParagraphStyle("ce", parent=BASE, fontName="Helvetica-Bold", fontSize=9, leading=12, textColor=CYAN)
COVER_TITLE = ParagraphStyle("ct", parent=BASE, fontName="Helvetica-Bold", fontSize=30, leading=36, textColor=WHITE)
COVER_K = ParagraphStyle("ck", parent=BASE, fontName="Helvetica-Bold", fontSize=7.5, leading=10, textColor=CYAN)
COVER_V = ParagraphStyle("cv", parent=BASE, fontSize=11, leading=15, textColor=WHITE)
COVER_VB = ParagraphStyle("cvb", parent=COVER_V, fontName="Helvetica-Bold", fontSize=13, leading=17)

_REPLACE = {"₹": "INR ", "→": "->", "←": "<-", "✓": "", "✔": "", " ": " ", "−": "-", "\t": "    "}
_BULLET = re.compile(r"^\s*[-*•]\s+(.*)$")


def _safe(text) -> str:
    """Text the built-in PDF fonts can show (Windows-1252). Anything else becomes '?'
    rather than a missing-glyph box; the rupee sign is written as 'INR'."""
    text = str(text or "")
    for a, b in _REPLACE.items():
        text = text.replace(a, b)
    return text.encode("cp1252", "replace").decode("cp1252")


def _x(text) -> str:
    return escape(_safe(text))


def _p(text: str, style=BASE) -> Paragraph:
    return Paragraph(_x(text).replace("\n", "<br/>"), style)


def _paras(text: str, style=BASE) -> list:
    """Long text as flowables that can split across pages. Blank lines separate
    paragraphs; lines starting with "- " or "* " become a bulleted list."""
    out: list = []
    for block in (b for b in re.split(r"\n\s*\n", str(text or "")) if b.strip()):
        plain: list[str] = []

        def flush():
            if plain:
                out.append(Paragraph(_x("\n".join(plain)).replace("\n", "<br/>"), style))
                out.append(Spacer(1, 4))
                plain.clear()

        for line in block.strip("\n").split("\n"):
            m = _BULLET.match(line)
            if m:
                flush()
                out.append(Paragraph(_x(m.group(1)), BULLET, bulletText="•"))
            else:
                plain.append(line.strip())
        flush()
        out.append(Spacer(1, 3))
    return out


def _group(n: int) -> str:
    """Indian digit grouping: 12,34,567."""
    s = str(n)
    if len(s) <= 3:
        return s
    head, tail = s[:-3], s[-3:]
    parts = []
    while len(head) > 2:
        parts.insert(0, head[-2:])
        head = head[:-2]
    if head:
        parts.insert(0, head)
    return ",".join(parts) + "," + tail


def fmt_money(amount, currency: str) -> str:
    """ISO code + amount ("INR 1,50,000.00"). INR uses lakh/crore grouping."""
    amount = Decimal(amount)
    if currency == "INR":
        sign = "-" if amount < 0 else ""
        whole, frac = f"{abs(amount):.2f}".split(".")
        return f"INR {sign}{_group(int(whole))}.{frac}"
    return f"{currency} {amount:,.2f}"


def fmt_date(d: date | None) -> str:
    return d.strftime("%d %B %Y") if d else "-"


def _num(value) -> str:
    return f"{value.normalize():f}"


def _grid(rows, widths):
    t = Table(rows, colWidths=widths, repeatRows=1, splitInRow=1)
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, MIST]),
        ("LINEBELOW", (0, 1), (-1, -1), 0.5, LINE),
        ("TOPPADDING", (0, 0), (-1, -1), 6.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
    ]))
    return t


class SectionHeading(Flowable):
    """Numbered section title with the cyan accent rule."""

    def __init__(self, number: str, title: str):
        super().__init__()
        self.number = number
        self.para = Paragraph(_x(title), H2)
        self._ph = 17

    def wrap(self, aw, ah):
        self.width = aw
        _w, self._ph = self.para.wrap(aw - 13 * mm, ah)
        self.height = self._ph + 9
        return aw, self.height

    def draw(self):
        c = self.canv
        top = self.height
        c.setFillColor(OCEAN)
        c.setFont("Helvetica-Bold", 13.5)
        c.drawString(0, top - 13.5, self.number)
        self.para.drawOn(c, 13 * mm, top - self._ph)
        c.setStrokeColor(LINE)
        c.setLineWidth(0.6)
        c.line(0, 2, self.width, 2)
        c.setStrokeColor(CYAN)
        c.setLineWidth(1.6)
        c.line(0, 2, 13 * mm - 3, 2)


class ScheduleBar(Flowable):
    """Stacked bar: each payment's share of the total."""

    PALETTE = [(OCEAN, WHITE), (CYAN, NAVY), (colors.HexColor("#5B9BD5"), WHITE), (colors.HexColor("#7FE3F2"), NAVY),
               (NAVY_2, WHITE), (colors.HexColor("#93A8BB"), NAVY)]

    def __init__(self, shares: list[float]):
        super().__init__()
        self.shares, self.height = shares, 7 * mm

    def wrap(self, aw, ah):
        self.width = aw
        return aw, self.height

    def draw(self):
        c = self.canv
        total = sum(self.shares) or 1
        x = 0.0
        for i, share in enumerate(self.shares):
            fill, ink = self.PALETTE[i % len(self.PALETTE)]
            w = self.width * share / total
            c.setFillColor(fill)
            c.rect(x, 1.5, max(w - 1.2, 0.5), self.height - 3, fill=1, stroke=0)
            if w > 11 * mm:
                c.setFillColor(ink)
                c.setFont("Helvetica-Bold", 7.5)
                c.drawString(x + 4, self.height / 2 - 2.6, str(i + 1))
            x += w


def _timing(ph) -> str:
    return " · ".join(v for v in (ph.sequence, ph.duration) if v)


def _roadmap(phases, width: float) -> list:
    """Milestones as rows of numbered steps (a table, so long names wrap instead of clipping)."""
    out = []
    per_row = 4 if len(phases) > 3 else max(len(phases), 1)
    gap = 3 * mm
    col = (width - gap * (per_row - 1)) / per_row
    for start in range(0, len(phases), per_row):
        chunk = phases[start:start + per_row]
        cells, widths = [], []
        for slot in range(per_row):
            if slot:
                cells.append("")
                widths.append(gap)
            widths.append(col)
            if slot < len(chunk):
                ph = chunk[slot]
                cell = [Paragraph(f"STEP {start + slot + 1:02d}", STEP_N), Spacer(1, 2), Paragraph(_x(ph.name), STEP_T)]
                if _timing(ph):
                    cell += [Spacer(1, 2), Paragraph(_x(_timing(ph)), STEP_D)]
                cells.append(cell)
            else:
                cells.append("")
        t = Table([cells], colWidths=widths)
        style = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                 ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7)]
        for slot in range(len(chunk)):
            c = slot * 2
            style += [("BACKGROUND", (c, 0), (c, 0), MIST), ("LINEABOVE", (c, 0), (c, 0), 2.2, CYAN if (start + slot) % 2 else OCEAN)]
        t.setStyle(TableStyle(style))
        out += [t, Spacer(1, 3 * mm)]
    return out


def _tiles(tiles: list[tuple[str, str, str]], width: float) -> Table:
    gap = 3 * mm
    col = (width - gap * (len(tiles) - 1)) / len(tiles)
    cells, widths = [], []
    style = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 9), ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
             ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 4)]
    for i, (k, v, note) in enumerate(tiles):
        if i:
            cells.append("")
            widths.append(gap)
        cell = [Paragraph(_x(k.upper()), TILE_K), Spacer(1, 3), Paragraph(_x(v), TILE_V)]
        if note:
            cell += [Spacer(1, 2), Paragraph(_x(note), TILE_N)]
        cells.append(cell)
        widths.append(col)
        style += [("BACKGROUND", (i * 2, 0), (i * 2, 0), ICE), ("LINEBEFORE", (i * 2, 0), (i * 2, 0), 2.2, OCEAN)]
    t = Table([cells], colWidths=widths)
    t.setStyle(TableStyle(style))
    return t


def _items_table(items, cur: str, width: float, *, period: bool = False):
    show_disc = any(it.discount_percent for it in items)
    head = [_p("Item", HEAD), _p("Qty", HEAD_R), _p("Unit", HEAD), _p("Unit price", HEAD_R)]
    widths = [0, 14 * mm, 19 * mm, 33 * mm]
    if show_disc:
        head.append(_p("Disc.", HEAD_R))
        widths.append(14 * mm)
    head.append(_p("Amount / period" if period else "Amount", HEAD_R))
    widths.append(35 * mm)
    widths[0] = width - sum(widths)
    rows = [head]
    for it in items:
        body = f"<b>{_x(it.name)}</b>"
        if period and it.billing != "ONE_TIME":
            body += f" <font color='#1261A0' size='7.5'>{_x(it.get_billing_display().upper())}</font>"
        if it.description:
            body += f"<br/><font color='#52616D' size='8.2'>{_x(it.description).replace(chr(10), '<br/>')}</font>"
        row = [Paragraph(body, CELL), _p(_num(it.quantity), CELL_R), _p(it.unit or "-", CELL), _p(fmt_money(it.unit_price, cur), CELL_R)]
        if show_disc:
            row.append(_p(f"{_num(it.discount_percent)}%" if it.discount_percent else "-", CELL_R))
        row.append(_p(fmt_money(it.line_total, cur), CELL_RB))
        rows.append(row)
    return _grid(rows, widths)


def _draw_mark(canv, x: float, top: float, height: float, *, fill=None):
    """The TQ mark alone, ``height`` tall, top-left at (x, top)."""
    s = height / 120.0
    canv.saveState()
    canv.translate(x, top)
    canv.scale(s, -s)
    canv.translate(0, -9.76)
    canv.scale(0.13937, 0.13937)
    for colour, d in MARK_PATHS:
        canv.setFillColor(fill or colors.HexColor(colour))
        canv.drawPath(_svg_path(canv, d), fill=1, stroke=0)
    canv.restoreState()


def _fit(text: str, font: str, size: float, max_width: float) -> str:
    text = _safe(text)
    if stringWidth(text, font, size) <= max_width:
        return text
    while text and stringWidth(text + "...", font, size) > max_width:
        text = text[:-1]
    return text.rstrip() + "..."


class _ProposalCanvas(rl_canvas.Canvas):
    """Draws the running header/footer with "Page x of y" once the page count is known."""

    footer_left = ""
    header_right = ""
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
            if self._pageNumber > 1:  # page 1 is the cover
                self._decorate(total)
            super().showPage()
        super().save()

    def _decorate(self, total: int):
        w, h = A4
        _draw_mark(self, MARGIN, h - 10.6 * mm, 5.4 * mm)
        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(INK)
        self.drawString(MARGIN + 7.2 * mm, h - 14.4 * mm, "Tavqen Technology")
        self.setFont("Helvetica", 7.8)
        self.setFillColor(INK_3)
        self.drawRightString(w - MARGIN, h - 14.4 * mm, self.header_right)
        self.setStrokeColor(LINE)
        self.setLineWidth(0.6)
        self.line(MARGIN, h - 18 * mm, w - MARGIN, h - 18 * mm)
        self.line(MARGIN, 14 * mm, w - MARGIN, 14 * mm)
        self.setFont("Helvetica", 7.5)
        centre = "DRAFT PREVIEW - NOT SENT" if self.draft else "Confidential"
        room = (w - stringWidth(centre, "Helvetica-Bold", 7.5)) / 2 - MARGIN - 4 * mm
        self.drawString(MARGIN, 9.5 * mm, _fit(self.footer_left, "Helvetica", 7.5, room))
        self.drawRightString(w - MARGIN, 9.5 * mm, f"Page {self._pageNumber} of {total}")
        if self.draft:
            self.setFillColor(AMBER)
            self.setFont("Helvetica-Bold", 7.5)
            self.drawCentredString(w / 2, 9.5 * mm, "DRAFT PREVIEW - NOT SENT")
        else:
            self.drawCentredString(w / 2, 9.5 * mm, "Confidential")


class _NumberedCanvas(_ProposalCanvas):
    """Footer-only variant ("Page x of y" on every page) used by other documents (invoices)."""

    def save(self):
        total = len(self._pages)
        for state in self._pages:
            self.__dict__.update(state)
            w, _h = A4
            self.setStrokeColor(LINE)
            self.setLineWidth(0.6)
            self.line(18 * mm, 14 * mm, w - 18 * mm, 14 * mm)
            self.setFont("Helvetica", 7.5)
            self.setFillColor(INK_3)
            self.drawString(18 * mm, 9.5 * mm, _safe(self.footer_left))
            self.drawRightString(w - 18 * mm, 9.5 * mm, f"Page {self._pageNumber} of {total}")
            rl_canvas.Canvas.showPage(self)
        rl_canvas.Canvas.save(self)


def _draw_cover(canv, *, version, proposal, company: str, issued: date, draft: bool):
    w, h = A4
    canv.saveState()
    canv.setFillColor(NAVY)
    canv.rect(0, 0, w, h, fill=1, stroke=0)
    _draw_mark(canv, w - 112 * mm, h - 70 * mm, 150 * mm, fill=colors.HexColor("#10233A"))  # faint backdrop
    canv.setFillColor(CYAN)
    canv.rect(0, h - 4 * mm, w, 4 * mm, fill=1, stroke=0)
    draw_logo(canv, MARGIN, h - 22 * mm, 58 * mm, dark=True)

    text_w = w - 2 * MARGIN - 10 * mm
    y = h - 92 * mm
    eyebrow = Paragraph("PROPOSAL" + (" &nbsp;&middot;&nbsp; DRAFT PREVIEW" if draft else ""), COVER_EYEBROW)
    eyebrow.wrap(text_w, 20 * mm)
    eyebrow.drawOn(canv, MARGIN, y)
    canv.setFillColor(CYAN)
    canv.rect(MARGIN, y - 5 * mm, 18 * mm, 1.2 * mm, fill=1, stroke=0)
    title = Paragraph(_x(version.title), COVER_TITLE)
    _tw, th = title.wrap(text_w, 200 * mm)
    if th > 80 * mm:  # very long titles: step the size down rather than run into the blocks below
        title = Paragraph(_x(version.title), ParagraphStyle("ct2", parent=COVER_TITLE, fontSize=20, leading=25))
        _tw, th = title.wrap(text_w, 200 * mm)
    title.drawOn(canv, MARGIN, y - 12 * mm - th)

    col_w = (w - 2 * MARGIN - 10 * mm) / 2
    client = [version.client_company or version.client_name, version.client_name if version.client_company else "", version.client_email]
    blocks = [("PREPARED FOR", client), ("PREPARED BY", [company, settings.SITE_URL.replace("https://", "").replace("http://", "")])]
    for i, (label, lines) in enumerate(blocks):
        x = MARGIN + i * (col_w + 10 * mm)
        k = Paragraph(label, COVER_K)
        k.wrap(col_w, 10 * mm)
        k.drawOn(canv, x, 96 * mm)
        yy = 94 * mm
        for n, line in enumerate(v for v in lines if v):
            para = Paragraph(_x(line), COVER_VB if n == 0 else COVER_V)
            _pw, ph = para.wrap(col_w, 40 * mm)
            yy -= ph + 1.5
            para.drawOn(canv, x, yy)

    canv.setFillColor(NAVY_2)
    canv.rect(0, 0, w, 44 * mm, fill=1, stroke=0)
    meta = [("PROPOSAL NO.", proposal.proposal_number or "-"), ("VERSION", str(version.version_number)),
            ("DATE", fmt_date(issued)), ("VALID UNTIL", fmt_date(version.valid_until))]
    cell_w = (w - 2 * MARGIN) / len(meta)
    for i, (k, v) in enumerate(meta):
        x = MARGIN + i * cell_w
        canv.setFont("Helvetica-Bold", 7.2)
        canv.setFillColor(CYAN)
        canv.drawString(x, 27 * mm, k)
        canv.setFont("Helvetica-Bold", 11)
        canv.setFillColor(WHITE)
        canv.drawString(x, 20.5 * mm, _fit(v, "Helvetica-Bold", 11, cell_w - 4 * mm))
    canv.setFont("Helvetica", 7.5)
    canv.setFillColor(colors.HexColor("#93A8BB"))
    canv.drawString(MARGIN, 9.5 * mm, "Confidential - prepared exclusively for the recipient named above.")
    canv.restoreState()


def render_version(version, *, draft: bool = False) -> bytes:
    from apps.cms.models import SiteSettings

    from .models import ProposalSettings
    from .outline import document_outline

    site = SiteSettings.load()
    cfg = ProposalSettings.load()
    proposal = version.proposal
    cur = version.currency
    site_name = site.site_name or "Tavqen Technology"
    company = cfg.company_legal_name or site_name
    host = settings.SITE_URL.replace("https://", "").replace("http://", "")
    issued = version.sent_at.date() if version.sent_at else date.today()
    buf = io.BytesIO()
    width = PAGE_W - 2 * MARGIN
    doc = BaseDocTemplate(
        buf, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=24 * mm, bottomMargin=20 * mm,
        title=_safe(f"{proposal.proposal_number} v{version.version_number} - {version.title}"),
        author=_safe(company), subject="Proposal", creator=_safe(site_name),
    )
    plain = dict(leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    doc.addPageTemplates([
        PageTemplate(id="cover", frames=[Frame(MARGIN, MARGIN, width, PAGE_H - 2 * MARGIN, id="cover", **plain)],
                     onPage=lambda c, _d: _draw_cover(c, version=version, proposal=proposal, company=company, issued=issued, draft=draft)),
        PageTemplate(id="body", frames=[Frame(MARGIN, 20 * mm, width, PAGE_H - 44 * mm, id="body", **plain)]),
    ])
    story: list = [NextPageTemplate("body"), PageBreak()]

    items = list(version.line_items.all())
    main_items = [i for i in items if i.in_total]
    recurring_items = [i for i in items if i.billing != "ONE_TIME" and not i.is_optional]
    optional_items = [i for i in items if i.is_optional]
    deliverables = list(version.deliverables.all())
    phases = list(version.phases.all())
    schedule = list(version.payment_schedule.all())
    taxes = list(version.taxes.all())
    outline = document_outline(version)
    recurring_totals: dict[str, Decimal] = {}
    for it in recurring_items:
        recurring_totals[it.billing] = recurring_totals.get(it.billing, Decimal("0.00")) + it.line_total
    periods = [(key, label) for key, label in (("MONTHLY", "per month"), ("QUARTERLY", "per quarter"), ("YEARLY", "per year")) if key in recurring_totals]

    # ---- Overview page -----------------------------------------------------
    story += [_p("PROPOSAL OVERVIEW", EYEBROW), Spacer(1, 3), _p(version.title, H1), Spacer(1, 8)]
    tiles = []
    if main_items:
        tiles.append(("Investment", fmt_money(version.total, cur), "Including the taxes shown" if taxes else "One-time total"))
    if periods:
        key, label = periods[0]
        tiles.append(("Recurring", fmt_money(recurring_totals[key], cur), label + (" - see pricing for all" if len(periods) > 1 else "")))
    if phases:
        first_line = (version.timeline_summary or "").strip().split("\n")[0]
        tiles.append(("Delivery plan", f"{len(phases)} milestone{'s' if len(phases) != 1 else ''}", first_line[:70]))
    tiles.append(("Valid until", fmt_date(version.valid_until), f"Version {version.version_number}"))
    story += [_tiles(tiles[:4], width), Spacer(1, 12)]

    client_lines = [v for v in (version.client_name, version.client_company, version.client_email) if v]
    by_lines = [company] + ([f"Tax registration: {cfg.company_tax_id}"] if cfg.company_tax_id else [])
    by_lines += [v for v in (site.contact_email, site.phone) if v]
    if site.address:
        by_lines += site.address.splitlines()
    by_lines.append(host)
    parties = Table([[[_p("PREPARED FOR", EYEBROW), Spacer(1, 3), _p("\n".join(client_lines) or "-", BASE)],
                      [_p("PREPARED BY", EYEBROW), Spacer(1, 3), _p("\n".join(by_lines), BASE)]]], colWidths=[width / 2, width / 2])
    parties.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                                 ("TOPPADDING", (0, 0), (-1, -1), 0)]))
    story += [parties, Spacer(1, 14)]

    numbered = [(f"{n:02d}", b) for n, b in enumerate(outline, 1)]
    closing_no = f"{len(outline) + 1:02d}"
    if len(outline) >= 4:
        entries = [(no, b["title"]) for no, b in numbered] + [(closing_no, "Validity and acceptance")]
        toc_rows = [Paragraph(f"<font color='#1261A0'><b>{no}</b></font>&nbsp;&nbsp;&nbsp;{_x(title)}", TOC) for no, title in entries]
        half = (len(toc_rows) + 1) // 2
        toc = Table([[toc_rows[:half], toc_rows[half:]]], colWidths=[width / 2, width / 2])
        toc.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 0), (-1, -1), 0)]))
        story += [_p("CONTENTS", EYEBROW), Spacer(1, 4), toc, PageBreak()]

    def heading(no: str, title: str, need: float = 34 * mm) -> list:
        # CondPageBreak keeps a heading together with the start of its content.
        return [CondPageBreak(need), Spacer(1, 10), SectionHeading(no, title), Spacer(1, 7)]

    for no, block in numbered:
        kind = block["type"]
        if kind == "text":
            story += heading(no, block["title"]) + _paras(block["text"])
        elif kind == "deliverables":
            rows = [[_p("#", HEAD), _p("Deliverable", HEAD), _p("Quantity / scope", HEAD)]]
            for i, d in enumerate(deliverables, 1):
                body = f"<b>{_x(d.title)}</b>"
                if d.description:
                    body += f"<br/><font color='#52616D' size='8.2'>{_x(d.description).replace(chr(10), '<br/>')}</font>"
                rows.append([_p(f"{i:02d}", CELL), Paragraph(body, CELL), _p(d.quantity or "-", CELL)])
            story += heading(no, block["title"], 45 * mm) + [_grid(rows, [11 * mm, width - 51 * mm, 40 * mm])]
        elif kind == "phases":
            story += heading(no, block["title"], 60 * mm) + _roadmap(phases, width)
            if any(ph.description for ph in phases):
                rows = [[_p("Milestone", HEAD), _p("What happens", HEAD), _p("Timing", HEAD)]]
                for i, ph in enumerate(phases, 1):
                    rows.append([_p(f"{i:02d}  {ph.name}", CELL_B), _p(ph.description or "-", CELL), _p(_timing(ph) or "-", CELL)])
                story += [Spacer(1, 2), _grid(rows, [46 * mm, width - 84 * mm, 38 * mm])]
        elif kind == "pricing":
            story += heading(no, block["title"], 55 * mm)
            if main_items:
                story.append(_items_table(main_items, cur, width))
                totals = [[_p("Subtotal", CELL), _p(fmt_money(version.subtotal, cur), CELL_R)]]
                if version.discount_amount:
                    label = f"Discount ({_num(version.discount_value)}%)" if version.discount_type == "PERCENT" else "Discount"
                    totals += [[_p(label, CELL), _p("- " + fmt_money(version.discount_amount, cur), CELL_R)],
                               [_p("Taxable amount", CELL), _p(fmt_money(version.taxable_amount, cur), CELL_R)]]
                for tx in taxes:
                    totals.append([_p(f"{tx.name} ({_num(tx.rate)}%)", CELL), _p(fmt_money(tx.amount, cur), CELL_R)])
                totals.append([Paragraph("<font color='#FFFFFF'><b>Total</b></font>", CELL),
                               Paragraph(f"<font color='#FFFFFF'><b>{_x(fmt_money(version.total, cur))}</b></font>", CELL_R)])
                tt = Table(totals, colWidths=[46 * mm, 46 * mm], hAlign="RIGHT")
                tt.setStyle(TableStyle([
                    ("BACKGROUND", (0, -1), (-1, -1), NAVY), ("TOPPADDING", (0, 0), (-1, -1), 4.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                    ("TOPPADDING", (0, -1), (-1, -1), 7), ("BOTTOMPADDING", (0, -1), (-1, -1), 7),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8), ("LINEBELOW", (0, 0), (-1, -2), 0.4, LINE),
                ]))
                story += [Spacer(1, 6), KeepTogether([tt])]
            else:
                story.append(_p("This proposal has no one-time charges." if recurring_items else "No priced items.", MUTED))
            if cfg.tax_note:
                story += [Spacer(1, 5), _p(cfg.tax_note, MUTED)]
            elif not taxes and main_items:
                story += [Spacer(1, 5), _p("Amounts are shown without taxes. Applicable taxes, if any, are charged as required by law.", MUTED)]
            if recurring_items:
                rows = [[_p(f"Total {label}", CELL_B), _p(fmt_money(recurring_totals[key], cur), CELL_RB)] for key, label in periods]
                rt = Table(rows, colWidths=[46 * mm, 46 * mm], hAlign="RIGHT")
                rt.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), ICE), ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                                        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5)]))
                story += [CondPageBreak(40 * mm), Spacer(1, 8), _p("Recurring charges", H3),
                          _p("Billed per period in addition to the total above, before applicable taxes.", MUTED), Spacer(1, 4),
                          _items_table(recurring_items, cur, width, period=True), Spacer(1, 5), KeepTogether([rt])]
            if optional_items:
                story += [CondPageBreak(40 * mm), Spacer(1, 8), _p("Optional items", H3),
                          _p("Available on request. Not included in the total above; amounts are before applicable taxes.", MUTED),
                          Spacer(1, 4), _items_table(optional_items, cur, width, period=any(i.billing != "ONE_TIME" for i in optional_items))]
        elif kind == "schedule":
            rows = [[_p("#", HEAD), _p("Payment", HEAD), _p("Due", HEAD), _p("Share", HEAD_R), _p("Amount", HEAD_R)]]
            for i, s_ in enumerate(schedule, 1):
                share = f"{_num(s_.percentage)}%" if s_.percentage is not None else "-"
                rows.append([_p(str(i), CELL), _p(s_.description, CELL_B), _p(s_.due_condition or "-", CELL), _p(share, CELL_R),
                             _p(fmt_money(s_.amount, cur), CELL_RB)])
            story += heading(no, block["title"], 45 * mm)
            if len(schedule) > 1 and all(s_.amount > 0 for s_ in schedule):
                story += [ScheduleBar([float(s_.amount) for s_ in schedule]), Spacer(1, 4)]
            story.append(_grid(rows, [9 * mm, width - 113 * mm, 50 * mm, 18 * mm, 36 * mm]))

    # ---- Closing: validity and acceptance -----------------------------------
    half_w = (width - 8 * mm) / 2
    sign = Table([[
        [_p("FOR THE CLIENT", EYEBROW), Spacer(1, 18), _p("Name and title", MUTED), Spacer(1, 18), _p("Signature and date", MUTED)],
        "",
        [_p(f"FOR {company.upper()}", EYEBROW), Spacer(1, 18), _p("Name and title", MUTED), Spacer(1, 18), _p("Signature and date", MUTED)],
    ]], colWidths=[half_w, 8 * mm, half_w])
    sign.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("BOX", (0, 0), (0, 0), 0.6, LINE), ("BOX", (2, 0), (2, 0), 0.6, LINE),
                              ("TOPPADDING", (0, 0), (-1, -1), 9), ("BOTTOMPADDING", (0, 0), (-1, -1), 9), ("LEFTPADDING", (0, 0), (-1, -1), 9)]))
    closing = [
        _p(f"This proposal (version {version.version_number}) is valid until {fmt_date(version.valid_until)}. After that date the scope, "
           "timeline and prices may need to be confirmed again.", BASE),
        Spacer(1, 5),
        _p(f"To accept or decline it, or to ask a question, use the secure link provided by {site_name}. An online acceptance is recorded "
           "with the name, time and version accepted as a business response; it is not a digital signature. Work begins once the "
           "engagement is confirmed in writing by both parties.", BASE),
        Spacer(1, 10),
        _p("If a signed copy is required, this block may be completed on paper:", MUTED), Spacer(1, 4), sign,
    ]
    story += [CondPageBreak(75 * mm), Spacer(1, 10), SectionHeading(closing_no, "Validity and acceptance"), Spacer(1, 7), KeepTogether(closing)]

    # A per-render subclass (not class attributes) so concurrent renders never share footer text.
    canvas_cls = type("ProposalCanvas", (_ProposalCanvas,), {
        "footer_left": _safe(f"{company} · {proposal.proposal_number} · Version {version.version_number}"),
        "header_right": _fit(version.title, "Helvetica", 7.8, 105 * mm),
        "draft": draft,
    })
    doc.build(story, canvasmaker=canvas_cls)
    return buf.getvalue()
