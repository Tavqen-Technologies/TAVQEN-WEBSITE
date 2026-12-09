# Phase 3 Final Report: Redesign & CMS Integration

**Branch:** `redesign/phase-3` (from tag `pre-redesign-baseline`) · **Date:** 2026-11-30 ·
**Committed / pushed / deployed:** nothing (awaiting approval)

## Status by requirement

### Completed

| Area | Item |
|---|---|
| Pages | Home, Company (`/about`), Services (`/what-we-build`), **Service detail (`/what-we-build/<slug>`, new)**, Products, Product detail, Our Work (`/projects`), Project detail, Careers, Start a Project (`/contact`); Job detail, Legal and 404 restyled. Existing features kept: product/project filters and pagination, downloads (verified only), galleries/lightbox, updates, deep links, preview banners. |
| Routes | All existing routes preserved; one new route added |
| CMS | Existing models extended additively plus one join model (`SectionMedia`); every new field editable in the existing CMS (services, products, projects, careers, navigation, pages, sections, settings); no page builder or second CMS |
| CMS bug | Item rows no longer lose extra keys on save (found during this phase) |
| SEO | Service detail pages in the engine: server tags, canonical, `Service` + `BreadcrumbList` JSON-LD, sitemap, link graph, slug-change redirects, media usage; unknown slugs → HTTP 404 |
| Redirects | 10 design URLs → existing URLs (301), verified with curl and Playwright |
| Inquiry form | Multiple services, new AI type, INR budgets, no preselection, honeypot, reference shown; CRM lead and email kept |
| Application form | Résumé upload (PDF/DOC/DOCX ≤ 5 MB) and explicit, unchecked-by-default consent; general "Pitch yourself" and per-role applications |
| Bug: proposal "Loading proposal" | Root cause (global SwiftShader in the test harness) fixed; regression test added |
| Bug: ImageTool routing | All product links use real slugs; `/products/tavqen-imagetool` is its own record; legacy `/product?id=imagetool` → 301 → opens ImageTool (Vitest) |
| Bug: product navigation | Products in navigation, footer, orbit, rows and related use `/products/<slug>`; service links go to detail pages instead of anchors |
| Responsive | 13 routes × 390/768/1280/1440: 0 overflow, no console errors; Playwright 6-width matrix passed |
| Accessibility | AA colour substitutions; contrast audit of every route: 0 failures; pause controls and reduced motion; ARIA tabs; focus-trapped mobile menu |
| Font | Selawik (OFL 1.1) bundled with `OFL.txt` and a provenance README |
| 3D | Removed from public pages (module kept) |
| Tests | Django 237 OK · Vitest 61/61 · tsc clean · build OK · Playwright 41/41. No test removed. |
| Data safety | Backups before each DB write; migrations rehearsed; original rows verified identical; no production data used |
| Docs | 13 documents in this folder |

### Partially completed

| Item | What is missing |
|---|---|
| Service detail **content** | Template and CMS fields are done, but the 8 service records have empty detail fields, so pages show only the populated blocks (see KNOWN_ISSUES C-5). The content must come from the owner; nothing was invented. |
| Comparison with Phase 1 screenshots | Layout, structure and palette match. Copy and imagery intentionally differ wherever the CMS holds the owner's real content (approved: preserve records, no invented claims). Design-only elements with no real data are omitted: testimonials, phone-card claims, "22+ tools", design sample projects. |

### Not completed

| Item | Reason |
|---|---|
| Lint | The project has no ESLint configuration (pre-existing); adding tooling was out of scope |

### Blocked

| Item | Blocker |
|---|---|
| Playwright re-run after the final Products `?id=` change | Port 5174 (hard-coded in the e2e harness) is held by a Vite server for the design repository that this work did not start, so it was left running. Covered by Vitest. |
| Commits | Require explicit approval (see below) |

### Not verified

- Screen readers (NVDA/VoiceOver) and non-Chromium browsers.
- GitHub repository visibility and the status of the earlier security incident. No Git history
  operations were performed.
- Production deployment (not requested, not performed).

## Owner decisions still open

1. Replace the Tavqen PDF logo and cover, which show third-party artwork (KNOWN_ISSUES C-1).
2. Fill in or unpublish the placeholder content (C-2 … C-7).
3. Registered legal name for the footer (C-9).
4. Whether to keep the earlier private artifact (T-8).

## Proposed commit groups (not executed; awaiting approval)

Each group is staged by explicit path. Never staged: `docs/SEO_ENGINE_USER_MANUAL.pdf`,
`backend/db.sqlite3*`, backups, `backend/media/`, private media, `.env`, e2e state.

1. **feat(backend): additive CMS/content fields for the redesign.** Models, validators,
   serializers, views and the 8 migrations in `careers`, `cms`, `inquiries`, `products`,
   `projects`, `services`, `crm`, `proposals`; `apps/crm/tests.py`.
2. **feat(seo): register service detail pages.** `apps/seo/engine.py`, `signals.py`, `views.py`.
3. **feat(cms): redesign seed sections, design redirects, asset import, navigation labels.**
   `seed_site.py`, `import_design_assets.py`, `apply_design_navigation.py`.
4. **test(backend): redesign coverage.** `apps/core/test_redesign.py`.
5. **feat(web): design foundation.** `index.css`, `src/assets/fonts/selawik/*`,
   `components/site/*`, `components/ui/Icon.tsx`, `SocialIcon.tsx`, `lib/types.ts`,
   `lib/queries.ts`, `lib/contact.ts`, layout (`Navbar`, `Footer`, `PublicLayout`).
6. **feat(web): redesigned public pages and service detail route.** `components/sections/*`,
   `pages/public/*`, `App.tsx`, `components/forms/*`.
7. **feat(admin): CMS fields for the redesign.** `admin/resources.ts`, `admin/fields.tsx`,
   `admin/pages/AdminPages.tsx`.
8. **test(web): update and extend tests; harness fixes.** `src/test/*`,
   `e2e/{public,responsive}.spec.ts`, `e2e/helpers.ts`, `e2e/start-backend.mjs`,
   `playwright.config.ts`.
9. **docs: Phase 3 implementation reports.** `documentation/phase-3-implementation/*`.

## How to review locally

```bash
cd backend && python manage.py runserver 127.0.0.1:8000      # dev DB
cd website && npx vite                                        # http://localhost:5173
# CMS: /admin  ·  new route: /what-we-build/web-development
```
