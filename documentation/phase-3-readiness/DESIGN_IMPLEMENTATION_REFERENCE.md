# Design Implementation Reference

Single reference for the Phase 3 implementation team. It records the **approved decisions** and the **actual rendered design** from Phase 1 (`D:\tavqen_web_design\TAVQEN-Web\documentation\design-analysis\` — `DESIGN_SYSTEM.md` computed styles, `PAGE_BY_PAGE_ANALYSIS.md`, `RESPONSIVE_ANALYSIS.md`, 328 screenshots).

---

## 1. Approved decisions (user, 2026-11-30)

| # | Decision | Implementation meaning |
|---|---|---|
| 1 | Preserve all existing URLs | Canonicals stay `/`, `/what-we-build`, `/products`, `/products/<slug>`, `/projects`, `/projects/<slug>`, `/about`, `/careers`, `/careers/<slug>`, `/contact`, `/legal/<slug>` (= Phase 2 BD-01 **Option A**) |
| 2 | Redirect design URLs to existing ones | 301 rules in SEO → Redirect manager (§6) |
| 3 | Public brand: **Tavqen Technology** | All visible copy, navbar/footer wordmark text, `site_name`, titles, alt text. Replace the design's "TAVQEN Technologies/Technology" variants |
| 4 | Legal name where appropriate | Footer copyright line, legal pages, Organization `legalName`, proposals/invoices. **The exact registered legal name must be supplied by the owner** — the design's "TAVQEN Technologies Private Limited" is unverified design copy. Store in existing `SEOGlobalSettings.organization_legal_name` (currently empty) and expose it to the footer |
| 5 | Inquiry: multiple services incl. **AI** | Services multi-select from CMS `Service` records; add AI choice; keep `POST /api/v1/inquiries/`, CRM lead creation, e-mails |
| 6 | Applications: résumé upload + explicit consent | Keep existing backend requirements (both already required); add both controls to the design's quick-apply form |
| 7 | Match the **actual rendered** design | Screenshots/computed styles are the reference, not the uncompiled class intent |
| 8 | Correct verified rendering bugs | Only the defects listed in §4.1 |
| 9 | Use the design's palette and typography | §2, §3 — scoped to the public site |
| 10 | Local SQLite DB is the development DB | Backed up (`DATABASE_BACKUP_REPORT.md`); test data is not business content |
| 11 | Review existing Git changes before implementation | `GIT_BASELINE_AUDIT.md`; commits await approval |

## 2. Colour (rendered palette)

| Token (proposed, namespaced) | Hex | Role |
|---|---|---|
| `--color-tq-blue` | `#0088CC` | Brand blue: links, active nav, eyebrow text, icons, gradient end, focus/hover borders |
| `--color-tq-cyan` | `#00C4FF` | Accent borders (/25–/60), glows `rgba(0,196,255,…)`, timeline dots, selection |
| `--color-tq-cyan-bright` | `#00D4FF` | Gradient start |
| `--color-tq-navy` | `#0B132B` | Headings, primary text, dark pill buttons, dark CTA card |
| `--color-tq-muted` | `#64748B` | Body/description text |
| `--color-tq-body-strong` | `#475569` | Stronger secondary text |
| `--color-tq-subtle` | `#94A3B8` | Tertiary text, captions |
| `--color-tq-border` | `#E2E8F0` | 1px borders, dividers |
| `--color-tq-border-strong` | `#CBD5E1` | Inactive dots, dashed lines |
| `--color-tq-page` | `#F8FAFC` | Page/section background, inputs |
| `--color-tq-ice` | `#E0F7FF` | Icon tiles, soft badges |
| `--color-tq-sky` | `#F0F9FF` | Gradient mid-stop, active row tint |
| `--color-tq-slate-100` | `#F1F5F9` | Inner dividers, code chips |
| `--color-tq-hero` | `#EAE8E4` | Home hero background only |
| Accents | `#9BE3DF` mint, `#F59E0B` amber, `#10B981` emerald, `#E11D48`/`#FFE4ED` rose, `#0284C7`/`#38BDF8` sky, `#0F766E`/`#E6FAF8` teal, `#132145`/`#0F244A`/`#1E293B` navy partners | Small per-item accents only |

Gradients: primary CTA/highlight `linear-gradient(to right, #00D4FF, #0088CC)`; soft panel `to bottom right, #F8FAFC, #F0F9FF, rgba(224,247,255,.5)`; progress bar `#00D4FF→#0088CC→#00D4FF` + `0 0 8px rgba(0,196,255,.9)`; timeline spine `#00D4FF→#0088CC→#9BE3DF`; serpentine `#00D4FF→#0088CC→#0B132B`; dark card `#0B132B→#132145`; ambient glow `radial-gradient(ellipse, rgba(0,196,255,.14), rgba(155,227,223,.12) 45%, transparent 72%)`; dot grid `radial-gradient(rgba(0,196,255,.25) 1px, transparent 1px) 16px` (variants `rgba(0,136,204,.14)` 18px; FAQ `#CBD5E1` 24px); architectural grid `rgba(0,136,204,.055) 1px / 44px`.

Do **not** use the design repo's declared-but-unused theme (`#9be3df` primary, `#eae8e4` background, pink accent) as tokens.

**Scoping rule:** the public site and the CMS share `website/src/index.css @theme`. Add the palette under a distinct namespace and apply it in public components only; do not change existing semantic tokens (`accent`, `ink`, `line`, `--shadow-xs` …) used by the CMS.

**Accessibility note (owner awareness):** the approved palette's gradient highlight text starts at `#00D4FF` (≈1.9:1 on white) and captions use `#94A3B8` at 10–11.5px (≈2.6:1); both are below WCAG AA. The original site enforced AA. Implement as rendered (approved), but record this as an accepted risk or have the owner approve a darker gradient start for text only.

## 3. Typography (rendered)

### 3.1 Font stacks
- **Sans (rendered):** `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif` — no web font. Screenshots were rendered on Windows → **Segoe UI**. On macOS/iOS it becomes SF Pro, on Android Roboto: the look varies by device.
- **Mono:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace` (Consolas in screenshots).
- **Serif:** decorative quote glyph only.

### 3.2 Recommendation for consistent cross-device rendering
Segoe UI cannot be self-hosted (licence). To preserve the observed appearance everywhere:
- Use `font-family: "Segoe UI", "Selawik", -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;` and **self-host Selawik** (Microsoft's open-source, Segoe-UI-metric-compatible fallback font) as `woff2` font files. Windows keeps exact screenshot fidelity; other platforms get Segoe-like metrics, so line breaks, widths and heights match the screenshots.
- Font files are static assets (no package change). **To verify in Phase 3:** Selawik licence terms (published by Microsoft under an open font licence), glyph coverage (₹ symbol, dashes) and visual sign-off on macOS/Android.
- Fallback option if Selawik is rejected: keep the exact system stack (zero new assets, OS-dependent look). Inter (already a project dependency) is **not** recommended because it changes the observed appearance on Windows.
- Remove Manrope/Inter from public components only; the CMS keeps its fonts.

### 3.3 Type scale (rendered; mobile = base values because `xs:` never compiled)
| Role | ≥1024 | 640–1023 | <640 | Weight | Line-height | Tracking |
|---|---|---|---|---|---|---|
| Home hero H1 | 70px (64 md) | 48px | 26px | 500 (400 mobile) | 1.12 | −0.035em |
| Section H2 / page H1 (SectionHeading) | 40px | 30px sm / 36px md | 21px | 700 (600 mobile) | **use 1.15–1.2** (bug fix §4.1) | −0.025em |
| Company hero H1 | 44px | 36px | 28px | 500 | 1.15 | −0.035em |
| Product detail H1 | 46px | 36px | 24px | 700 | 1.15 | tight |
| Project detail H1 | 52px (md) | 48px | 30px | 500 | 1.12 | tight |
| Our Work CTA H2 | 54px | 48px | 30px | 600 + italic highlight | 1.08 | −0.025em |
| CTA banner H2 | 36–40px | 30px | 20–24px | 700 | 1.375 | tight |
| Card H3 large / standard | 22–26px / 15–18px | 20 / 15–16 | 18 / 14–15 | 600–700 | snug | tight |
| Body large / body / small | 15–17 / 13–14.5 / 11–12.5px | — | 13–14 / 12–13 / 10.5–11 | 400 | 1.625 | — |
| Eyebrow pill | 12px uppercase | — | 10px | 600 | — | 0.05em |
| Mono label | 9–11px uppercase | — | — | 600–700 | — | 0.1–0.16em |
| Nav link | 13.5px (13) | — | 14px menu | 400 / active 600 | — | — |
| Button | 13–14px | 12.5px | 12px | 500–600 | — | — |
| Footer heading / link | 12px uppercase bold / 14px | — | — | 700 / 400 | — | wider |

## 4. Rendered vs intended — rules

**Critical:** the original project uses **Tailwind v4**, where many class names that did *not* compile in the design repo (Tailwind 3.4) **do** compile: `shadow-xs`, `shadow-2xs`, `py-18`, `py-22`, `px-4.5`, `h-7.5`, `w-13`, `backdrop-blur-xs`, `outline-hidden`, `duration-250/400/600`, `scale-120`. Copying the design's class strings verbatim would produce the **intended** look, not the approved **rendered** look (and `shadow-xs` would pick up the CMS's own `--shadow-xs` token). **Translate from rendered computed values; never copy class strings blindly.**

### 4.1 Verified rendering bugs to correct (decision 8)
| # | Bug (Phase 1 evidence) | Correction |
|---|---|---|
| B-1 | Gradient-highlight heading words clip descenders (line-height computed = font size at md/lg) — R-23, DESIGN_SYSTEM §2.4 | Line-height 1.15–1.2 on headings with gradient spans |
| B-2 | `glowGradient` passes a class string into `style.background` → project-card hover glow never renders — R-22 | Implement the per-project accent radial glow on hover (subtle, as intended) |
| B-3 | Our Work mobile sticky selector covers ~25% of the viewport and overlaps card images — RESPONSIVE R2 | Non-overlapping compact selector (e.g. non-sticky or collapsing) |
| B-4 | Careers mobile: role details render far below the list with no feedback — R7 | Scroll to / reveal details next to the selected role on mobile |
| B-5 | Services showcase tab titles truncate at desktop ("Mobile App Developm…") — R5 | Use `short_title` or allow wrapping |
| B-6 | Serpentine text compressed to ≈11px at 768–900px — R6 | Raise the serpentine breakpoint or font floor |
| B-7 | Testimonial role text truncated on mobile — R8 (section itself awaits genuine testimonials) | Allow wrap |
| B-8 | `no-scrollbar` undefined → WebKit may show scrollbars on product scrollers — R10 | Proper hidden-scrollbar utility for horizontal scrollers |
| B-9 | Typo "Client Projects &; Deliverables" — R-24 | Correct text |
| B-10 | Hard-coded counts ("1" badges, "2 catalogued products", "01 / 04", "Creative Tools 0") — R-24, I-70 | Compute from data; hide empty categories |
| B-11 | Functional defects: product→product stale content, ImageTool→PDF, no 404, `/home` URL, fake form success, global arrow-key capture, "Pitch Yourself" opens role form, marquee looks clickable, "Send another message" keeps values, preselected budget/services | Resolved by the original architecture and Phase 2 interaction rules |
| B-12 | Auto-advancing sections and animations ignoring `prefers-reduced-motion` | Pause control + stop under reduced motion |

### 4.2 Kept as rendered (intended-but-uncompiled styling is **not** reproduced)
| Item | Rendered result to match |
|---|---|
| `xs:` refinements (~120) | Base (smallest) values apply below 640px |
| `shadow-xs` / `shadow-2xs` on chips/buttons | No shadow |
| `py-18` / `py-22` section paddings | Fallback padding (e.g. Home "Our Work" 40px at all widths; Home services/products 40px until 1024px then 96/80px) |
| Half-step sizes (`px-4.5`, `h-7.5`, `w-13`…) | Content-sized elements as in screenshots (e.g. logo 24px tall at all widths) |
| `animate-in` / `fade-in` / `slide-in` / `zoom-in` | Instant state changes (mobile menu, why panel, success states) |
| `backdrop-blur-xs` | No blur |
| `duration-250/400/600` | 150ms default |
| `scale-120` (active orbit node) | No enlargement |

If a "kept as rendered" item turns out to look broken in the browser, raise it for owner approval before treating it as a bug.

## 5. Layout, spacing, shape, motion (rendered)

- **Breakpoints:** `sm 640`, `md 768`, `lg 1024`, `xl 1280` (identical to Tailwind v4 defaults). No `xs`. Navbar desktop links from 768px (design) — note the original navbar uses `68rem`; follow the design's 768px with label fit verified.
- **Containers:** 1180px standard; 1120 narrow; 1060 compact; 1220 wide editorial; 1160 form page; 1152 (`max-w-6xl`) service detail; side padding 16 / 24 (sm) / 32px (lg).
- **Grids:** 12-col splits 5/7, 6/6, 7/5, 8/4; card grids 2/3/4/6 cols.
- **Section rhythm:** typical 40px (mobile) → 64px (sm) → 96px (lg) where compiled; see §4.2 exceptions; sections separated by 1px `#E2E8F0`, backgrounds alternate `#F8FAFC`/white; page tops 96–160px for the fixed header.
- **Radii:** pills full; icon tiles 8–12px; inputs 12px; cards 16–22px; feature panels 24–30px; hero/CTA panels 34–40px; phone mock-ups 18–26px.
- **Shadows:** card `0 4px 20px rgba(15,23,42,.03)`; card hover `0 16px 36px rgba(0,196,255,.12)`; active `0 12px 36px rgba(0,196,255,.08)`; panel `0 16px 45px rgba(15,23,42,.06)`; CTA `0 20px 50px rgba(0,196,255,.08)`; primary button `0 8px 25px rgba(0,196,255,.25)` → hover `0 10px 30px rgba(0,196,255,.35)`; navbar rest `0 4px 24px rgba(0,0,0,.05)` / scrolled `0 12px 36px rgba(15,23,42,.08)`.
- **Components:** follow `DESIGN_SYSTEM.md §9` (primary/secondary/dark buttons, text link, eyebrow pill, card, icon tile, chip, input, status dot) with the §4.2 rendered adjustments.
- **Motion:** GSAP `power3.out`; reveal opacity 0→1 + 20–26px rise, 0.6–0.8s, once; hover lift 4px / scale 1.02; marquee 45s; orbit 55s; auto-cycles 2.4–4.8s (with pause); no inertial wheel scrolling.
- **Icons:** lucide-style 2px line icons (design uses `lucide-react`; the original has an internal `Icon` set — extend it, or add the package only with explicit approval since package changes are controlled).

## 6. URLs and redirects

| Design URL | Redirect (301) to |
|---|---|
| `/home` | `/` |
| `/company` | `/about` |
| `/services` | `/what-we-build` |
| `/service` (any `?id=`) | `/what-we-build` (middleware matches path only) |
| `/product` (any `?id=`) | `/products` |
| `/our-work`, `/work` | `/projects` |
| `/career` | `/careers` |
| `/start-a-project`, `/project` | `/contact` |
| `/projects/<slug>` | unchanged (same pattern as design) |

New canonical route family: **`/what-we-build/<service-slug>`** for service detail pages — must be registered in `apps/seo/engine.py` (otherwise served as HTTP 404 + noindex). Navigation labels may read "Company", "Services", "Our Work", "Start a Project" while URLs stay unchanged (CMS Navigation data). Keep `<!--seo:start-->/<!--seo:end-->` in `website/index.html`. Existing SEO records, canonicals and redirects are preserved (`documentation/phase-2-analysis/SEO_PRESERVATION_PLAN.md`).

## 7. CMS

Reuse existing models and editors; additive extensions only (`documentation/phase-2-analysis/CMS_GAP_ANALYSIS.md` GAP-01…GAP-16): section `highlight`, CTA secondary/note, `SectionMedia`, Service detail fields + related services + AI icon, Product `stats`, Project short title/impact/stats/accent, Job code/experience/compensation/tech stack, SiteSettings WhatsApp/office hours/availability text, CMS items-editor schemas. No new CMS, no page builder. Testimonials model only if genuine testimonials are confirmed.

## 8. Forms

| Form | Endpoint (unchanged) | Design changes |
|---|---|---|
| Project inquiry | `POST /api/v1/inquiries/` → `ProjectInquiry` + CRM lead + team/acknowledgement e-mail | Multi-select services from CMS (incl. **AI**) stored as a list with a derived `project_type`; add `ai` project type; INR budget options; no preselection; honeypot kept; success shows reference number |
| Job application | `POST /api/v1/applications/` (multipart) | Quick-apply layout with **résumé upload (PDF/DOC/DOCX)** and **explicit consent checkbox** (both already required server-side); portfolio URL; message ≥20 chars; experience level folded into the message or an optional field; "Pitch Yourself" = general application |

## 9. Content truth (unchanged from Phase 2)
Do not publish unverified design content: the four client projects and their images (never use the images), the five testimonials, SOC-2/uptime/24-7/NDA/response-time claims, unrelated product phone images, the 2026 founding year, roles and salaries — until the owner confirms each.
