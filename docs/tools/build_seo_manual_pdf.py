"""Build docs/SEO_ENGINE_USER_MANUAL.pdf from docs/SEO_ENGINE_USER_MANUAL.md.

Documentation tooling only (not part of the website). Run from the repository root:

    backend/.venv/Scripts/python.exe docs/tools/build_seo_manual_pdf.py      (Windows)
    backend/.venv/bin/python docs/tools/build_seo_manual_pdf.py              (Linux/macOS)

Supports the Markdown subset the manual uses: front matter, # to #### headings,
paragraphs, "-" and "1." lists, pipe tables, images with "Figure N." captions,
> blockquotes, fenced code blocks, **bold**, *italic*, `code` and [links](url).
Uses ReportLab (already a backend dependency) and the Tavqen logo geometry from
apps/proposals/pdf.py so the manual matches the proposal documents.
"""

from __future__ import annotations

import os
import re
import sys
from datetime import date
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from PIL import Image as PILImage  # noqa: E402
from reportlab.lib import colors  # noqa: E402
from reportlab.lib.enums import TA_CENTER, TA_LEFT  # noqa: E402
from reportlab.lib.pagesizes import A4  # noqa: E402
from reportlab.lib.styles import ParagraphStyle  # noqa: E402
from reportlab.lib.units import mm  # noqa: E402
from reportlab.pdfbase import pdfmetrics  # noqa: E402
from reportlab.pdfbase.ttfonts import TTFont  # noqa: E402
from reportlab.pdfgen import canvas as rl_canvas  # noqa: E402
from reportlab.platypus import (  # noqa: E402
    BaseDocTemplate, CondPageBreak, Flowable, Frame, Image, KeepTogether, NextPageTemplate, PageBreak, PageTemplate, Paragraph,
    Preformatted, Spacer, Table, TableStyle,
)
from reportlab.platypus.tableofcontents import TableOfContents  # noqa: E402

from apps.proposals.pdf import draw_logo  # noqa: E402  (pure drawing code; no Django setup needed)

SRC = ROOT / "docs" / "SEO_ENGINE_USER_MANUAL.md"
OUT = ROOT / "docs" / "SEO_ENGINE_USER_MANUAL.pdf"

OCEAN = colors.HexColor("#1261A0")
CYAN = colors.HexColor("#00CFE8")
ICE = colors.HexColor("#EAF4F8")
MIST = colors.HexColor("#F4F8FA")
LINE = colors.HexColor("#E5EDF2")
INK = colors.HexColor("#17212B")
INK2 = colors.HexColor("#52616D")
INK3 = colors.HexColor("#66757F")
WARN_BG = colors.HexColor("#FCF6E6")
WARN = colors.HexColor("#875800")

# ---- fonts (Manrope/Inter are web fonts only in this repo; Segoe UI is the readable fallback) ----
FONT_DIR = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"


def _register():
    pairs = {"TQ": "segoeui.ttf", "TQ-Bold": "segoeuib.ttf", "TQ-Italic": "segoeuii.ttf", "TQ-BoldItalic": "segoeuiz.ttf",
             "TQ-Semi": "seguisb.ttf", "TQ-Mono": "consola.ttf", "TQ-Sym": "seguisym.ttf"}
    ok = all((FONT_DIR / f).exists() for f in pairs.values())
    if not ok:
        return {"body": "Helvetica", "bold": "Helvetica-Bold", "italic": "Helvetica-Oblique", "semi": "Helvetica-Bold", "mono": "Courier", "sym": "Helvetica"}
    for name, f in pairs.items():
        pdfmetrics.registerFont(TTFont(name, str(FONT_DIR / f)))
    pdfmetrics.registerFontFamily("TQ", normal="TQ", bold="TQ-Bold", italic="TQ-Italic", boldItalic="TQ-BoldItalic")
    return {"body": "TQ", "bold": "TQ-Bold", "italic": "TQ-Italic", "semi": "TQ-Semi", "mono": "TQ-Mono", "sym": "TQ-Sym"}


F = _register()

BODY = ParagraphStyle("body", fontName=F["body"], fontSize=9.6, leading=14.2, textColor=INK, spaceAfter=5)
SMALL = ParagraphStyle("small", parent=BODY, fontSize=8.4, leading=11.6, textColor=INK2, spaceAfter=0)
CELL = ParagraphStyle("cell", parent=BODY, fontSize=8.2, leading=11, spaceAfter=0)
CELL_HEAD = ParagraphStyle("cellh", parent=CELL, fontName=F["bold"], textColor=OCEAN)
H1 = ParagraphStyle("h1", fontName=F["semi"], fontSize=22, leading=27, textColor=INK, spaceBefore=0, spaceAfter=10)
H2 = ParagraphStyle("h2", fontName=F["semi"], fontSize=14.5, leading=19, textColor=OCEAN, spaceBefore=12, spaceAfter=6)
H3 = ParagraphStyle("h3", fontName=F["semi"], fontSize=11.6, leading=15.5, textColor=INK, spaceBefore=9, spaceAfter=4)
H4 = ParagraphStyle("h4", fontName=F["bold"], fontSize=10, leading=14, textColor=INK, spaceBefore=7, spaceAfter=3)
CAPTION = ParagraphStyle("cap", parent=BODY, fontName=F["italic"], fontSize=8.2, leading=11.2, textColor=INK2, spaceBefore=3, spaceAfter=10)
BULLET = ParagraphStyle("bullet", parent=BODY, leftIndent=13, bulletIndent=2, spaceAfter=2.5)
CODE = ParagraphStyle("code", fontName=F["mono"], fontSize=7.8, leading=10.4, textColor=INK, backColor=MIST, borderPadding=7, leftIndent=4, rightIndent=4, spaceBefore=4, spaceAfter=10)
TOC0 = ParagraphStyle("toc0", fontName=F["semi"], fontSize=10.5, leading=15, textColor=INK, leftIndent=0, spaceBefore=5)
TOC1 = ParagraphStyle("toc1", fontName=F["body"], fontSize=8.8, leading=12.4, textColor=INK2, leftIndent=14)

# ---- inline markdown -> ReportLab mini-HTML ----


def inline(text: str) -> str:
    t = escape(text)
    t = re.sub(r"`([^`]+)`", lambda m: f'<font name="{F["mono"]}" size="8.4" color="#0E5289">{m.group(1)}</font>', t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<i>\1</i>", t)
    t = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<link href="\2" color="#1261A0">\1</link>', t)
    t = t.replace("✓", f'<font name="{F["sym"]}">✓</font>')
    return t


# ---- flowables ----


class Callout(Flowable):
    """Blockquote: ice (or amber for warnings) panel with a cyan left bar."""

    def __init__(self, html: str, width: float, warning: bool):
        super().__init__()
        self.p = Paragraph(html, ParagraphStyle("q", parent=BODY, spaceAfter=0, textColor=INK))
        self.width, self.warning = width, warning

    def wrap(self, aw, ah):
        self.inner_w = aw - 22
        _, h = self.p.wrap(self.inner_w, ah)
        self.h = h + 16
        return aw, self.h

    def draw(self):
        c = self.canv
        c.setFillColor(WARN_BG if self.warning else ICE)
        c.roundRect(0, 0, self.inner_w + 22, self.h, 4, stroke=0, fill=1)
        c.setFillColor(WARN if self.warning else CYAN)
        c.rect(0, 0, 3, self.h, stroke=0, fill=1)
        self.p.drawOn(c, 13, 8)


class Rule(Flowable):
    def __init__(self, width, color=CYAN, thickness=1.6):
        super().__init__()
        self.width, self.color, self.thickness = width, color, thickness

    def wrap(self, aw, ah):
        return self.width, self.thickness

    def draw(self):
        self.canv.setFillColor(self.color)
        self.canv.rect(0, 0, self.width, self.thickness, stroke=0, fill=1)


# ---- document ----


class ManualDoc(BaseDocTemplate):
    def __init__(self, path, meta):
        super().__init__(str(path), pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=20 * mm, bottomMargin=20 * mm,
                         title="Tavqen Technology — SEO Engine Complete User Manual", author="Tavqen Technology",
                         subject="SEO Engine user manual", creator="Tavqen Technology")
        self.meta = meta
        frame = Frame(self.leftMargin, self.bottomMargin, self.width, self.height, id="main")
        self.addPageTemplates([PageTemplate(id="cover", frames=[frame], onPage=self._cover), PageTemplate(id="body", frames=[frame], onPageEnd=self._decorate)])
        self.chapter = ""

    def beforeDocument(self):
        self.chapter = ""  # multiBuild runs several passes; start each without a carried-over chapter

    def afterFlowable(self, flowable):
        if isinstance(flowable, Paragraph) and getattr(flowable, "_toc_level", None) is not None:
            level, text = flowable._toc_level, flowable.getPlainText()
            key = f"h{id(flowable)}"
            self.canv.bookmarkPage(key)
            self.canv.addOutlineEntry(text, key, level=level, closed=level > 0)
            if level == 0:
                self.chapter = text
            self.notify("TOCEntry", (level, text, self.page, key))

    def _decorate(self, canv, doc):
        w, h = A4
        canv.saveState()
        canv.setStrokeColor(LINE)
        canv.setLineWidth(0.6)
        canv.line(doc.leftMargin, h - 13 * mm, w - doc.rightMargin, h - 13 * mm)
        canv.setFont(F["semi"], 7.6)
        canv.setFillColor(OCEAN)
        canv.drawString(doc.leftMargin, h - 11 * mm, "TAVQEN TECHNOLOGY")
        canv.setFont(F["body"], 7.6)
        canv.setFillColor(INK3)
        canv.drawRightString(w - doc.rightMargin, h - 11 * mm, (self.chapter or "SEO Engine — Complete User Manual")[:90])
        canv.line(doc.leftMargin, 13 * mm, w - doc.rightMargin, 13 * mm)
        canv.drawString(doc.leftMargin, 9 * mm, f"SEO Engine — Complete User Manual · v{self.meta.get('version', '1.0')} · {self.meta.get('date', '')}")
        canv.drawRightString(w - doc.rightMargin, 9 * mm, f"Page {canv.getPageNumber()}")
        canv.restoreState()

    def _cover(self, canv, doc):
        w, h = A4
        canv.saveState()
        canv.setFillColor(colors.white)
        canv.rect(0, 0, w, h, stroke=0, fill=1)
        canv.setFillColor(ICE)
        canv.rect(0, 0, w, 78 * mm, stroke=0, fill=1)
        canv.setFillColor(CYAN)
        canv.rect(0, 78 * mm, w, 1.8, stroke=0, fill=1)
        canv.saveState()  # the logo routine sets character spacing for its wordmark; keep it local
        draw_logo(canv, doc.leftMargin, h - 26 * mm, 62 * mm)
        canv.restoreState()
        canv.setFillColor(OCEAN)
        canv.setFont(F["semi"], 11)
        canv.drawString(doc.leftMargin, h - 92 * mm, "TAVQEN TECHNOLOGY")
        canv.setFillColor(INK)
        canv.setFont(F["semi"], 30)
        canv.drawString(doc.leftMargin, h - 108 * mm, "SEO ENGINE —")
        canv.drawString(doc.leftMargin, h - 121 * mm, "COMPLETE USER MANUAL")
        canv.setFillColor(CYAN)
        canv.rect(doc.leftMargin, h - 130 * mm, 34 * mm, 2.2, stroke=0, fill=1)
        canv.setFillColor(INK2)
        canv.setFont(F["body"], 14)
        canv.drawString(doc.leftMargin, h - 143 * mm, "A Practical Guide for the SEO Team")
        canv.setFont(F["body"], 11.5)
        canv.drawString(doc.leftMargin, h - 152 * mm, "Beginner to Intermediate Level")
        canv.setFillColor(INK)
        canv.setFont(F["semi"], 9.5)
        y = 52 * mm
        for label, value in (("Version", self.meta.get("version", "1.0")), ("Prepared", self.meta.get("date", date.today().isoformat())),
                             ("Applies to", "Tavqen CMS · SEO workspace (after Phase 3)"), ("Audience", "SEO team and all Tavqen staff working with SEO")):
            canv.setFont(F["semi"], 9.5)
            canv.setFillColor(OCEAN)
            canv.drawString(doc.leftMargin, y, label.upper())
            canv.setFont(F["body"], 10.5)
            canv.setFillColor(INK)
            canv.drawString(doc.leftMargin + 32 * mm, y, value)
            y -= 8 * mm
        canv.setFont(F["body"], 7.8)
        canv.setFillColor(INK3)
        canv.drawString(doc.leftMargin, 14 * mm, "Internal training document · Screenshots: real Tavqen CMS, isolated copy of the development database.")
        canv.restoreState()


def heading(text: str, level: int):
    style = [H1, H2, H3, H4][level]
    p = Paragraph(inline(text), style)
    p._toc_level = level if level <= 1 else None
    return p


def image_flowables(path: str, caption: str, width: float):
    full = ROOT / "docs" / path
    with PILImage.open(full) as im:
        w, h = im.size
    max_h = 205 * mm if h / w > 1.2 else 150 * mm
    if h / w > 2.2:  # narrow, tall element shots (e.g. the sidebar): limit their width
        max_h = 120 * mm
    # Screenshots are 1.5x device pixels: size small panel shots naturally instead of stretching them.
    dw = min(width, w * 0.42)
    dh = dw * h / w
    if dh > max_h:
        dh = max_h
        dw = dh * w / h
    img = Image(str(full), width=dw, height=dh)
    img.hAlign = "CENTER"
    frame = Table([[img]], colWidths=[dw + 2])
    frame.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.6, LINE), ("LEFTPADDING", (0, 0), (-1, -1), 1), ("RIGHTPADDING", (0, 0), (-1, -1), 1),
                               ("TOPPADDING", (0, 0), (-1, -1), 1), ("BOTTOMPADDING", (0, 0), (-1, -1), 1)]))
    frame.hAlign = "CENTER"
    cap = Paragraph(inline(caption), CAPTION)
    return [KeepTogether([Spacer(1, 3), frame, cap])]


def table_flowable(rows: list[list[str]], width: float):
    ncol = len(rows[0])
    # Column widths proportional to content length (bounded), so short columns stay narrow.
    lengths = [max(min(len(r[i]) if i < len(r) else 0, 60), 6) for i in range(ncol) for r in rows[:1]]
    lengths = []
    for i in range(ncol):
        vals = [len(re.sub(r"[*`]", "", r[i])) if i < len(r) else 0 for r in rows]
        lengths.append(max(6, min(sum(vals) / len(vals) * 1.0 + max(vals) * 0.25, 70)))
    total = sum(lengths)
    widths = [width * x / total for x in lengths]
    data = []
    for ri, r in enumerate(rows):
        style = CELL_HEAD if ri == 0 else CELL
        data.append([Paragraph(inline(c), style) for c in (r + [""] * (ncol - len(r)))])
    t = Table(data, colWidths=widths, repeatRows=1, splitInRow=1)
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (-1, 0), ICE),
        ("LINEBELOW", (0, 0), (-1, 0), 0.9, CYAN),
        ("LINEBELOW", (0, 1), (-1, -1), 0.5, LINE),
        ("BOX", (0, 0), (-1, -1), 0.6, LINE),
        ("TOPPADDING", (0, 0), (-1, -1), 4.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, MIST]),
    ]))
    return [t, Spacer(1, 8)]


def split_row(line: str) -> list[str]:
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    cells, cur, esc = [], "", False
    for ch in s:
        if ch == "\\" and not esc:
            esc = True
            continue
        if ch == "|" and not esc:
            cells.append(cur.strip())
            cur = ""
        else:
            cur += ch
        esc = False
    cells.append(cur.strip())
    return cells


def parse(md: str, width: float):
    meta = {}
    if md.startswith("---"):
        end = md.index("\n---", 3)
        for line in md[3:end].strip().splitlines():
            k, _, v = line.partition(":")
            meta[k.strip()] = v.strip()
        md = md[end + 4:]
    lines = md.splitlines()
    story, para, i = [], [], 0
    first_chapter = True

    def flush():
        nonlocal para
        if para:
            story.append(Paragraph(inline(" ".join(x.strip() for x in para)), BODY))
            para = []

    while i < len(lines):
        line = lines[i]
        s = line.strip()
        if not s:
            flush()
            i += 1
            continue
        if s.startswith("```"):
            flush()
            j = i + 1
            block = []
            while j < len(lines) and not lines[j].strip().startswith("```"):
                block.append(lines[j])
                j += 1
            story.append(Preformatted("\n".join(block), CODE))
            i = j + 1
            continue
        m = re.match(r"^(#{1,4}) (.*)$", s)
        if m:
            flush()
            level = len(m.group(1)) - 1
            if level == 0:
                if not first_chapter:
                    story.append(PageBreak())
                first_chapter = False
                story.append(Rule(28 * mm))
                story.append(Spacer(1, 8))
            else:
                story.append(CondPageBreak(30 * mm if level == 1 else 20 * mm))
            story.append(heading(m.group(2), level))
            i += 1
            continue
        m = re.match(r"^!\[(.*)\]\((.*)\)$", s)
        if m:
            flush()
            story += image_flowables(m.group(2), m.group(1), width)
            i += 1
            continue
        if s.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:|-]+\|$", lines[i + 1].strip()):
            flush()
            rows = [split_row(s)]
            j = i + 2
            while j < len(lines) and lines[j].strip().startswith("|"):
                rows.append(split_row(lines[j]))
                j += 1
            story += table_flowable(rows, width)
            i = j
            continue
        if s.startswith(">"):
            flush()
            block = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                block.append(lines[i].strip()[1:].strip())
                i += 1
            text = " ".join(block)
            story.append(Callout(inline(text), width, warning=text.lower().startswith("**warning")))
            story.append(Spacer(1, 7))
            continue
        m = re.match(r"^(\d+)\. (.*)$", s)
        if m or s.startswith("- "):
            flush()
            while i < len(lines):
                t = lines[i].strip()
                mm_ = re.match(r"^(\d+)\. (.*)$", t)
                if mm_:
                    story.append(Paragraph(inline(mm_.group(2)), BULLET, bulletText=f"{mm_.group(1)}."))
                elif t.startswith("- "):
                    story.append(Paragraph(inline(t[2:]), BULLET, bulletText="•"))
                elif t and not re.match(r"^(#|\||!\[|>|```)", t) and story:
                    # continuation line of the previous list item
                    prev = story.pop()
                    story.append(Paragraph(prev.text + " " + inline(t), BULLET, bulletText=prev.bulletText))
                else:
                    break
                i += 1
            story.append(Spacer(1, 4))
            continue
        if s == "---":
            flush()
            i += 1
            continue
        para.append(line)
        i += 1
    flush()
    return meta, story


def build():
    md = SRC.read_text(encoding="utf-8")
    probe = ManualDoc(OUT, {})
    meta, body = parse(md, probe.width)
    doc = ManualDoc(OUT, meta)
    toc = TableOfContents(dotsMinLevel=0)
    toc.levelStyles = [TOC0, TOC1]
    story = [NextPageTemplate("body"), PageBreak(), Rule(28 * mm), Spacer(1, 8), Paragraph("Contents", H1), Spacer(1, 4), toc, PageBreak()]
    doc.multiBuild(story + body)
    print(f"Wrote {OUT} ({OUT.stat().st_size / 1024 / 1024:.1f} MB)")


if __name__ == "__main__":
    build()
