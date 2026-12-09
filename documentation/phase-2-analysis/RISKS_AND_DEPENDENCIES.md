# Risks and Dependencies

Severity: **Critical** · **High** · **Medium** · **Low**. Type: **Verified** (observed in source/data) · **Potential** (depends on decisions/environment). Phase 1 risks (R-01…R-27) are referenced where relevant; Phase 2 risks are R2-nn.

---

## 1. Risk register

| ID | Severity | Type | Risk | Evidence | Mitigation | Owner |
|---|---|---|---|---|---|---|
| R2-01 | **Critical** | Verified | The SEO engine (`backend/apps/seo/`), CRM, client portal, proposals, 13 migrations and 48 modified files are **uncommitted**; a mistaken checkout/reset would lose them and Phase 3 migrations would depend on untracked parents | `git status` baseline | WS-0: commit baseline on a branch before any Phase 3 change (BD-13) | Owner + dev |
| R2-02 | **Critical** | Potential | Publishing unverified design content (testimonials, client projects + third-party images, certifications, salaries, founding year) | Phase 1 R-01, R-02, R-06; `CONTENT_AND_ASSET_MAPPING.md §1` | BD-02/04/05/08/16 sign-off; sections hidden by default; editors enter only approved content | Owner |
| R2-03 | High | Potential | Seeding design copy through `seed_site`/migrations bypasses editorial approval | Seed is create-if-missing with defaults | Seed neutral headings only; no claims | Dev |
| R2-04 | High | Verified | New public routes not registered in the SEO engine are served with **HTTP 404 + noindex** by `spa_index` | `seo/views.py resolve_public` status logic | WS-5 before WS-7 service detail goes live; acceptance test for status 200 | Dev |
| R2-05 | High | Potential | Engine changes break metadata for existing pages | Engine is shared by HTML, API, audit, CMS | Extend with new branches only; `apps/seo/tests.py` regression; SEO checklist | Dev |
| R2-06 | High | Verified | Public site and CMS share `index.css @theme` semantic tokens; changing them restyles the CMS; `--shadow-xs` name collides with design intent | `website/src/index.css` | Namespaced design tokens; CMS screenshot diff | Dev |
| R2-07 | High | Verified | Local database is development/test data (projects "pdf"/"vpn", test LinkedIn URL, empty published products, screenshots without alt) — reconciling against it could publish test data or miss production data | `DATABASE_AND_MODEL_ANALYSIS.md §6` | Identify authoritative DB (BD-13); content reconciliation there | Owner |
| R2-08 | High | Potential | Changing inquiry payload (services list, AI type) breaks validation or CRM lead creation (`create_lead_for_new_inquiry`) | `inquiries/views.py` | Additive field; derive `project_type`; CRM tests (`crm/tests.py`, `test_api.py`) | Dev |
| R2-09 | High | Verified | Design application form lacks résumé and consent, which the backend requires | `careers/serializers.py` | BD-10 (add fields to form) | Owner |
| R2-10 | Medium | Verified | Design gradient text (`#00D4FF` on white ≈1.9:1) and `#94A3B8` small text fail AA; original enforces AA | Phase 1 audit §8; `ARCHITECTURE.md` | Darken gradient start for text / use navy+blue highlight; keep AA tokens | Dev + design |
| R2-11 | Medium | Potential | URL Option B introduces many coordinated changes (engine, router, CMS map, fallback, seed defaults, tests) | `what-we-build` appears in 19 source/test files (+ `cms/migrations/0001_initial.py`) | Prefer Option A | Owner |
| R2-12 | Medium | Verified | Redirect middleware ignores query strings; `/service?id=x` cannot map per id | `seo/redirects.py` | Path-level 301 to listing (acceptable) | Dev |
| R2-13 | Medium | Verified | CMS items editor only edits title/description; editors cannot manage design item fields until GAP-03 | `admin/fields.tsx:236` | WS-4 before content entry | Dev |
| R2-14 | Medium | Potential | Bespoke interactions (card deck, serpentine, orbit, arc hub, sticky sync) add JS weight and a11y risk | Phase 1 R-17 | Port as isolated lazy components with reduced-motion fallbacks; budget QA | Dev |
| R2-15 | Medium | Potential | Performance regression vs recorded Lighthouse (mobile 83–89) from GSAP sections and large images | `PROJECT_PROGRESS.md` | Lazy sections, `sizes`, WebP, measure per page | Dev |
| R2-16 | Medium | Verified | Tests assert current routes/labels (`app.test.tsx`, `public.spec.ts`, `responsive.spec.ts`, `core/tests.py`, `seo/tests.py`) | grep | Update alongside changes | Dev |
| R2-17 | Medium | Potential | Product lifecycle conflicts (VPlayer Available vs In Development) and VPN absence confuse users | DB vs design | BD-07 | Owner |
| R2-18 | Medium | Verified | Tests last recorded green on 2026-11-22, before CRM/SEO/portal additions; current green status unknown | `PROJECT_PROGRESS.md` | WS-0 test run | Dev |
| R2-19 | Low | Verified | `fallback.ts` hero text ≠ DB hero text → small layout shift | D-5 | Align fallback with seed during WS-3 | Dev |
| R2-20 | Low | Potential | Removing 3D scenes leaves unused code/assets | `components/three` | Cleanup after BD-14 | Dev |
| R2-21 | Low | Potential | Adding packages (animation plugin, `lucide-react`) — package changes were out of scope in Phase 2 | — | Decide in Phase 3; or implement locally | Dev |
| R2-22 | Low | Verified | `SEOGlobalSettings.canonical_domain` empty; canonicals depend on `SITE_URL` env | DB | Set before launch | Owner/ops |
| R2-23 | Low | Potential | Footer legal links absent until legal pages published | Footer logic | BD-12 | Owner |

Phase 1 risks resolved or reduced by the original system: R-03 (fake forms → real endpoints), R-05 (legal pages mechanism exists), R-09 (stack now known: React 19 + Tailwind v4 + GSAP — high compatibility), R-10 (SEO engine exists), R-11 (router refetch), R-12 (real 404 + ImageTool record), R-13 partly (original a11y patterns), R-25 (canonical URLs).

## 2. Dependencies

### 2.1 Workstream dependencies
See `IMPLEMENTATION_BLUEPRINT.md §0`. Critical path: **WS-0 → WS-2 → (WS-4, WS-5) → WS-7 → WS-11 → WS-12**, with **WS-10 content** gated by business decisions.

### 2.2 Decision → workstream dependencies

| Decision | Unblocks |
|---|---|
| BD-13 | WS-0 (all work) |
| BD-01 | WS-2 service prefix, WS-5, ServiceDetailPage |
| BD-06 | WS-1 tokens/fonts |
| BD-03 | Services pages, service records |
| BD-07 | Products pages, media |
| BD-08 | Our Work, project detail, home work teaser |
| BD-02 | Testimonials (else hidden) |
| BD-04, BD-10 | Careers board + quick-apply |
| BD-09, BD-16, BD-17 | Start a Project page |
| BD-12 | Launch (privacy) |

### 2.3 External / environment dependencies

| Dependency | Status |
|---|---|
| Authoritative database (production/staging) | Unknown |
| Production domain, TLS, `SITE_URL`, canonical domain | Placeholders (`example.com`) per docs |
| SMTP credentials | Optional; console otherwise |
| Genuine media (projects, products, showcase) | Partly available (design repo product screenshots) |
| Design team confirmation of intended vs rendered design | Phase 1 K-10 |
| Cross-browser/real-device test access | Not yet arranged |

### 2.4 Technical dependencies inside the code

| Component | Depends on |
|---|---|
| Service detail page | `Service` fields (WS-2), engine route (WS-5), `useService` query, CMS fields (WS-4) |
| Home hero marquee | `SectionMedia` (WS-2) + CMS gallery in section editor (WS-4) |
| All design item collections | Items editor schemas (WS-4) |
| Footer badges | `NavigationItem.badge` (optional) |
| Contact WhatsApp/office hours | `SiteSettings` fields |
| Highlight phrases | `highlight` fields + engine `h1` |
| Inquiry services chips | BD-09 + `/services/` |
