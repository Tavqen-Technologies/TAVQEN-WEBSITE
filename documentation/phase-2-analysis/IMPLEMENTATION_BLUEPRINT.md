# Implementation Blueprint

Workstreams (not sub-phases) for Phase 3. Each lists what changes, why, files, dependencies, backend/frontend/CMS/database/SEO requirements, risks and acceptance criteria. **Nothing here has been implemented.** File paths are relative to the repository root.

## 0. Sequencing

```mermaid
flowchart LR
  WS0[WS-0 Baseline & safety] --> WS2[WS-2 Content model extensions]
  WS0 --> WS1[WS-1 Design foundation]
  WS2 --> WS3[WS-3 Section definitions]
  WS2 --> WS4[WS-4 CMS admin updates]
  WS2 --> WS5[WS-5 SEO integration]
  WS1 --> WS6[WS-6 Global chrome]
  WS1 & WS3 & WS4 --> WS7[WS-7 Page implementation]
  WS5 --> WS7
  WS7 --> WS8[WS-8 Forms]
  WS4 --> WS9[WS-9 Media]
  BD[Business decisions] --> WS10[WS-10 Content reconciliation]
  WS9 --> WS10
  WS7 & WS8 & WS10 --> WS11[WS-11 Responsive, a11y, performance]
  WS11 --> WS12[WS-12 Final verification]
```

Blocking business decisions per workstream are listed in `BUSINESS_DECISIONS_REQUIRED.md`.

---

## WS-0 — Baseline and safety (prerequisite)

| Item | Detail |
|---|---|
| What | Commit the current working tree (48 modified files + untracked SEO, CRM, client portal, proposals apps, migrations, docs) on a branch; create a Phase 3 branch from it; back up the DB (`backup_db`); identify the authoritative DB (production/staging vs local); run the three test suites for a green baseline; record Lighthouse baseline |
| Why | The SEO engine and 13 migrations exist only as uncommitted files; new migrations need stable parents; regressions must be measurable |
| Files | none changed (Git operations only; owner approval required) |
| Dependencies | BD-13 |
| Risks | Committing secrets — `.env` is git-ignored; verify before committing |
| Acceptance | `git status` clean on baseline branch; tests green; DB backup file exists; authoritative DB documented |

## WS-1 — Design foundation (frontend)

| Item | Detail |
|---|---|
| What | Add design tokens (namespaced), `xs` breakpoint, enter/exit animation utilities, decorative utilities (dot grid, line grid, beam, glow, watermark), fonts per BD-06; build `components/site/*` primitives (U-01…U-24 per `DESIGN_TO_COMPONENT_MAPPING.md`) and button/field/badge variants |
| Why | One normalised design system instead of copied class strings; CMS styling must not change |
| Files | `website/src/index.css`; `website/src/components/ui/Button.tsx`, `Field.tsx`, `States.tsx` (variants); new `website/src/components/site/*`; `website/src/components/ui/Icon.tsx` (extra glyphs) |
| Backend / CMS / DB | none |
| SEO | none |
| Risks | Token collisions with CMS (`--shadow-xs` already defined) (R2-06); contrast of cyan gradient text (R2-10) |
| Acceptance | Storybook-style test page or unit render tests for primitives; CMS screens visually unchanged (screenshot diff of `/admin` dashboard, pages editor); `tsc -b` and `oxlint` clean; AA contrast for all text tokens |

## WS-2 — Content model extensions (backend)

| Item | Detail |
|---|---|
| What | Additive fields/models per `CMS_GAP_ANALYSIS.md §4`: SiteSettings (GAP-01), PageContent/PageSection highlight + CTA secondary/note (GAP-02, GAP-10), `SectionMedia` (GAP-12), Service detail fields + `related_services` + `ai` icon (GAP-04), Product `stats` (GAP-06), Project fields (GAP-07), JobOpening fields (GAP-08), optional NavigationItem `badge` (GAP-09), inquiry change per BD-09 (GAP-11), Testimonial only if BD-02 (GAP-05) |
| Why | Design content has no storage today |
| Files | `backend/apps/cms/models.py`, `serializers.py`, `views.py` (page payload/section media prefetch); `backend/apps/services/models.py`, `serializers.py`, `views.py` (prefetch related services); `backend/apps/products/models.py`, `serializers.py`; `backend/apps/projects/models.py`, `serializers.py`; `backend/apps/careers/models.py`, `serializers.py`; `backend/apps/inquiries/models.py`, `serializers.py` (BD-09); `backend/apps/core/validators.py` (value/label validator); `backend/apps/core/serializers.py` (gallery helpers reuse); new migrations in each app; `backend/apps/core/access.py` (testimonials only) |
| Dependencies | WS-0 |
| Database | Additive migrations only; no data rewrite |
| SEO | `seo_title/seo_description` stay; engine changes in WS-5 |
| Risks | Migration ordering vs untracked migrations (R2-01); `PageKey` choice change avoided under Option A |
| Acceptance | `makemigrations --check` clean after; `migrate` on a copy of the authoritative DB succeeds; existing API responses unchanged except added keys; backend tests + new serializer tests pass |

## WS-3 — Section definitions (seed)

| Item | Detail |
|---|---|
| What | Extend `seed_site.PAGES` with new section keys (`DESIGN_TO_CMS_MAPPING.md §11`) using neutral, owner-approved headings; no unverified copy; `testimonials` section seeded with `is_visible=False` |
| Why | The page editor edits existing sections only; seed is idempotent and never overwrites |
| Files | `backend/apps/cms/management/commands/seed_site.py`; `website/src/lib/fallback.ts` (hero fallback = seeded hero) |
| Dependencies | WS-2, BD-19 (which old sections to hide) |
| Database | Inserts missing `PageSection` rows only |
| Risks | Seeding design copy that contains unverified claims (R2-03) |
| Acceptance | Running `seed_site` twice creates nothing the second time; existing section content byte-identical |

## WS-4 — CMS administration updates

| Item | Detail |
|---|---|
| What | `resources.ts`: new fields on Services (detail tab), Products (stats, feature benefit column), Projects, Job openings, Navigation (badge); Site settings form fields (`AdminPages.tsx`); `fields.tsx`: Repeater supports per-section item schemas (text, textarea, icon picker, lines→list, url), `stats/metrics` repeater (value/label), process repeater; `PagesEditor.tsx`: section item schema map, section gallery field, highlight + secondary CTA fields, page hero highlight; route map entry for service detail previews; optional Testimonials resource + sidebar entry |
| Why | Editors must manage all design content without code |
| Files | `website/src/admin/resources.ts`, `fields.tsx`, `pages/PagesEditor.tsx`, `pages/AdminPages.tsx`, `pages/ResourceEditPage.tsx` (preview path for services), `AdminLayout.tsx` (only if testimonials), `access.ts` (only if testimonials), `website/src/lib/types.ts` |
| Dependencies | WS-2 |
| Risks | Breaking existing item data (title/description must remain default schema) |
| Acceptance | Editor can create/edit/reorder every design collection item, upload hero showcase images, set highlight phrases, preview a draft service detail; Vitest tests for item schemas; e2e admin spec extended |

## WS-5 — SEO integration

| Item | Detail |
|---|---|
| What | Engine service kind (S-1), `h1` includes highlight (S-3), signals include `Service` (prefix per BD-01), image usage includes section media & service image (S-7), optional FAQPage (S-4) / Service schema (S-5) / sitemap toggle (S-6); create alias redirects in Redirect manager (S-8, data) ; Option B route remap only if chosen |
| Why | New routes otherwise return HTTP 404 + noindex; audit must stay truthful |
| Files | `backend/apps/seo/engine.py`, `signals.py`, `views.py` (`_media_usage`, inventory consumers), `audit.py` (kind labels if needed), `models.py` + migration (only for sitemap toggle), `backend/apps/seo/tests.py`; CMS `website/src/admin/seo/*` only if kind labels are hard-coded there |
| Dependencies | WS-2 |
| Risks | Breaking existing resolution (R2-05) |
| Acceptance | Tests: resolve 200 for published service, 404 for draft/unknown, sitemap includes services, breadcrumbs correct, slug change moves Page SEO; full `SEO_PRESERVATION_PLAN.md §10` checklist |

## WS-6 — Global chrome

| Item | Detail |
|---|---|
| What | Navbar → floating capsule + progress line (keep CMS links, focus trap, Escape, scroll lock, rem breakpoint, parent-active logic); Footer → 4-column design (CMS groups, badges, availability text, legal row, socials, contact incl. WhatsApp) |
| Files | `website/src/components/layout/Navbar.tsx`, `Footer.tsx`, `Logo.tsx` (if wordmark styling changes) |
| CMS | Rename header labels; add footer items for services/products; set availability text |
| Acceptance | Keyboard-only navigation of menu; existing e2e navigation tests pass (updated labels) |

## WS-7 — Page implementation

| Page | Files | Key data | Blocked by |
|---|---|---|---|
| Home | `pages/public/HomePage.tsx` + sections HeroShowcase, ServicesSticky, ProductRows, WorkTimeline, WhyPrinciples, HowSerpentine, FaqExplorer, (Testimonials) | `/pages/home/`, `/faqs/` | BD-02 (testimonials), BD-19 |
| Company | `pages/public/AboutPage.tsx` | `/pages/about/`, settings | BD-05, BD-14 |
| Services | `pages/public/WhatWeBuildPage.tsx` + ServicesShowcase, ServicesSticky, FounderReasons | `/pages/what-we-build/`, `/services/` | BD-03 |
| Service detail | **new** `pages/public/ServiceDetailPage.tsx`, route in `App.tsx`, `useService(slug)` in `lib/queries.ts` | `/services/<slug>/` | BD-01, BD-03 |
| Products | `pages/public/ProductsPage.tsx` + ProductsOrbit, ProductRows, EditorialTimeline, LifecycleStrip | `/pages/products/`, `/products/`, `/product-categories/` | BD-07 |
| Product detail | `pages/public/ProductDetailPage.tsx` | `/products/<slug>/` | BD-07 |
| Our Work | `pages/public/ProjectsPage.tsx` + WorkArcHub | `/pages/projects/`, `/projects/`, `/project-categories/` | BD-08 |
| Project detail | `pages/public/ProjectDetailPage.tsx` | `/projects/<slug>/` | BD-08 |
| Careers | `pages/public/CareersPage.tsx` + CareersBoard; `JobDetailPage.tsx` restyle | `/pages/careers/`, `/careers/` | BD-04, BD-10 |
| Start a Project | `pages/public/ContactPage.tsx` + StartHero | `/pages/contact/`, settings, `/services/` | BD-09, BD-16, BD-17 |
| Legal, 404 | `LegalPage.tsx`, `NotFoundPage.tsx` restyle | — | BD-12 |

Common rules: `<Seo>` on every page; one `<h1>`; real links; empty states when collections are empty (existing pattern); sections render only when `is_visible` and content exists; no hard-coded counts.
Acceptance per page: matches Phase 1 screenshots at 1440/768/390 (rendered-vs-intended choice per BD-18) with CMS content; all content editable; no console errors; e2e smoke test.

## WS-8 — Forms integration

| Item | Detail |
|---|---|
| What | Restyle `InquiryForm` to the Start-a-Project design (fields per `API_AND_INTEGRATION_ANALYSIS.md §3.1`; services from `Service` records; INR budgets; no preselection; honeypot kept; min-length hints; success shows reference; editable success copy optional); restyle `ApplicationForm` as quick-apply (portfolio URL, message, **résumé upload + consent** unless BD-10 relaxes; experience per BD-10; Pitch Yourself = general application) |
| Files | `website/src/components/forms/InquiryForm.tsx`, `ApplicationForm.tsx`, `website/src/lib/contact.ts` (service→type mapping incl. AI); backend only per BD-09/BD-10 (`inquiries/serializers.py`, `careers/serializers.py`) |
| Why | Design forms simulate success; original forms are real — keep the pipeline |
| Risks | Breaking CRM lead creation (R2-08) |
| Acceptance | Submissions stored, CRM lead created, team + acknowledgement e-mails sent (console in dev); throttling and honeypot still effective; validation errors displayed inline; existing backend tests pass |

## WS-9 — Media integration

| Item | Detail |
|---|---|
| What | Upload approved assets (genuine product screenshots, approved showcase images) via the CMS media library with alt text; attach to products/sections; configure default OG image |
| Files | none (data) |
| Dependencies | WS-4, BD-07, BD-08, CF-1/CF-4 decisions |
| Acceptance | SEO → Image SEO shows no missing alt text on public images; no prohibited asset (CF-1/CF-4) uploaded |

## WS-10 — Content reconciliation

| Item | Detail |
|---|---|
| What | Editors enter owner-approved content: services lineup (BD-03), product content/statuses (BD-07), projects (BD-08), testimonials (BD-02), roles (BD-04), company facts (BD-05/06), FAQs, CTAs, settings (WhatsApp, hours, socials, availability); unpublish/correct test data (projects "pdf"/"vpn", empty products, test LinkedIn URL); hide sections not in design (BD-19) |
| Files | none (CMS data) |
| Acceptance | Owner sign-off checklist per page; no unverified claim from `CONTENT_AND_ASSET_MAPPING.md §1` published |

## WS-11 — Responsive, accessibility, performance

| Item | Detail |
|---|---|
| What | Verify 360/390/768/1024/1280/1440; fix Phase 1 responsive issues (Our Work mobile selector, Careers inspector placement, xs refinements, descender clipping); a11y (keyboard, focus, labels, reduced motion, contrast, landmarks); performance (lazy-load GSAP-heavy sections, image `sizes`, no continuous animations off-screen) |
| Acceptance | Existing responsive e2e passes; axe/Lighthouse a11y 100 retained; Lighthouse perf not lower than baseline by more than an agreed margin |

## WS-12 — Final verification

| Item | Detail |
|---|---|
| What | Full backend/unit/e2e suites; SEO checklist; manual CMS walkthrough (edit → preview → publish for each design element); cross-browser (Chrome, Firefox, Safari) and real devices; deployment dry-run on staging |
| Acceptance | All suites green; SEO checklist complete; owner acceptance of each page |

---

## Files expected to change (consolidated)

**Backend:** `apps/cms/{models,serializers,views}.py`, `apps/cms/management/commands/seed_site.py`, `apps/services/{models,serializers,views}.py`, `apps/products/{models,serializers}.py`, `apps/projects/{models,serializers}.py`, `apps/careers/{models,serializers}.py`, `apps/inquiries/{models,serializers}.py` (BD-09), `apps/core/validators.py`, `apps/core/access.py` (BD-02 only), `apps/seo/{engine,signals,views}.py` (+ `models.py` optional), tests (`apps/core/tests.py`, `apps/seo/tests.py` + new), new migrations in `cms`, `services`, `products`, `projects`, `careers`, (`inquiries`), (`seo`).

**Frontend:** `src/index.css`, `src/App.tsx`, `src/lib/{queries,types,fallback,contact}.ts`, `src/components/layout/{Navbar,Footer}.tsx`, `src/components/ui/{Button,Field,States,Icon}.tsx`, `src/components/content/{blocks,cards}.tsx`, `src/components/forms/{InquiryForm,ApplicationForm}.tsx`, all `src/pages/public/*` except `ProposalViewPage.tsx`, new `src/pages/public/ServiceDetailPage.tsx`, new `src/components/site/*`, `src/components/sections/*`, CMS `src/admin/{resources.ts,fields.tsx,pages/PagesEditor.tsx,pages/AdminPages.tsx,pages/ResourceEditPage.tsx}` (+ `access.ts`, `AdminLayout.tsx` for testimonials), tests `src/test/app.test.tsx`, `e2e/public.spec.ts`, `e2e/responsive.spec.ts`, `e2e/admin.spec.ts`.

**Possibly (Phase 3 decision):** `website/package.json` (animation plugin, `lucide-react`) — not changed in Phase 2.

## Files and systems that should remain untouched

`backend/config/{settings.py,urls.py,seo_views.py}`, `backend/apps/seo/{redirects.py,robots.py,audit.py storage,insights.py,views_work.py}` (except listed engine touch points), `backend/apps/{accounts,audit,crm,proposals,client_portal,team,media_library}`, `backend/requirements.txt`, `deploy/*`, `.env*`, `website/vite.config.ts`, `website/src/components/layout/{PublicLayout,Seo}.tsx`, `website/src/lib/api.ts`, `website/src/admin/{seo,crm,clients,proposals}/*`, `website/src/client/*`, `website/src/components/proposal/*`, `website/src/pages/public/ProposalViewPage.tsx`, existing migrations, existing content records (edited only by editors after approval), SEO records and redirects.
