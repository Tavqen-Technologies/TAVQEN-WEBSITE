# Phase 2 — Original Tavqen Website, CMS & SEO Engine Analysis and Design Integration Blueprint

> **Status:** Phase 2 analysis complete (documentation only). **No application source, configuration, package, migration, database or Git setting was changed.**
> **Date:** 2026-11-30
> **Repository analysed (production foundation):** `D:\Tavqen_Website\tevqen_website\TAVQEN-WEBSITE` (branch `main`, HEAD `9e20eef "Alll done 2"`)
> **Design reference (Phase 1):** `D:\tavqen_web_design\TAVQEN-Web\documentation\design-analysis\` (15 documents, 328 screenshots)

---

## 1. Purpose

Phase 1 reverse-engineered the redesigned TAVQEN website (a standalone React 18 / Tailwind 3.4 / GSAP SPA with hard-coded content). Phase 2 analyses the **original, production Tavqen website** — its Django backend, custom CMS, SEO engine, database and React frontend — and produces a complete blueprint for implementing the new design **inside the existing system**, controlled by the existing CMS, without replacing the backend, CMS or SEO engine.

## 2. Headline facts (verified)

| Item | Finding | Evidence |
|---|---|---|
| Frontend | React 19 SPA, React Router 7, Tailwind CSS **v4**, TanStack Query, React Hook Form + Zod, Framer Motion, **GSAP 3.15**, Three.js/R3F | `website/package.json`, `website/src/App.tsx` |
| Backend | Django 6 + DRF + drf-spectacular + django-filter, SQLite (WAL) | `backend/config/settings.py`, `backend/requirements.txt` |
| CMS | Custom React admin at `/admin/*` (in the same SPA) over `/api/v1/admin/*`; Django admin only at `/django-admin/` for super admins | `website/src/admin/`, `backend/config/api_urls.py` |
| SEO | Custom engine (`apps/seo/engine.py`) used by server-rendered `index.html` (`config/seo_views.py`), `/api/v1/seo/resolve/`, sitemap, audit and CMS previews. Path-based redirects middleware. Per-path SEO with draft → review → publish workflow | `backend/apps/seo/*`, `backend/apps/cms/models.py: SEOSettings` |
| Public routes | `/`, `/what-we-build`, `/products`, `/products/:slug`, `/projects`, `/projects/:slug`, `/about`, `/careers`, `/careers/:slug`, `/contact`, `/legal/:slug`, 404 | `website/src/App.tsx` |
| Design routes | `/`, `/company`, `/services`, `/service?id=…` ×5, `/products`, `/product?id=…` ×2, `/our-work`, `/projects/<slug>` ×4, `/careers`, `/start-a-project` (18 URLs) | Phase 1 `PAGE_INVENTORY.md` |
| Database (local) | 81 tables, all 24 migration files applied; content is development/test data (0 Page-SEO records, 0 redirects) | Read-only (`mode=ro&immutable=1`) inspection of `backend/db.sqlite3` |
| Git | HEAD contains the base site; the SEO app, CRM, Client Portal, Proposals and 48 modified files exist **only as uncommitted working-tree changes** | `git status` (baseline captured before Phase 2) |

## 3. Document map

| # | File | Contents |
|---|---|---|
| 1 | `README.md` | This guide |
| 2 | `ORIGINAL_REPOSITORY_ANALYSIS.md` | Repository structure, architecture diagram, configuration, build & deployment |
| 3 | `BACKEND_ARCHITECTURE.md` | Django apps, request flow, base viewsets, permissions, middleware, submissions |
| 4 | `DATABASE_AND_MODEL_ANALYSIS.md` | Every relevant model, fields, relationships, CMS/public usage, change needed; data-integrity findings |
| 5 | `CMS_CURRENT_STATE.md` | Every CMS feature traced and classified (EXISTS AND WORKS … DOES NOT EXIST) |
| 6 | `FRONTEND_CURRENT_STATE.md` | Framework, routing, layouts, components, styling, data flow, hard-coded vs CMS content |
| 7 | `SEO_ENGINE_ANALYSIS.md` | Complete SEO engine analysis and how metadata reaches HTML |
| 8 | `API_AND_INTEGRATION_ANALYSIS.md` | All public/admin endpoints, forms, email, CRM, external integrations |
| 9 | `DESIGN_TO_PAGE_MAPPING.md` | All 18 design URLs + every original route, mapped |
| 10 | `DESIGN_TO_COMPONENT_MAPPING.md` | 16 design components, 9 page modules and 24 UI patterns vs existing components |
| 11 | `DESIGN_TO_CMS_MAPPING.md` | Section-by-section mapping of every design page to CMS sources |
| 12 | `CONTENT_AND_ASSET_MAPPING.md` | Content and media comparison; items requiring owner verification |
| 13 | `INTERACTION_INTEGRATION_MAPPING.md` | All 97 Phase 1 interactions vs original support |
| 14 | `CMS_GAP_ANALYSIS.md` | **Central deliverable** — 19 collections + 14 cross-cutting requirements verified against the real CMS |
| 15 | `SEO_PRESERVATION_PLAN.md` | How SEO records, URLs, redirects, sitemap and structured data are preserved and extended |
| 16 | `TARGET_ARCHITECTURE.md` | Proposed architecture; current vs target; existing/modified/new/untouched |
| 17 | `IMPLEMENTATION_BLUEPRINT.md` | Workstreams with files, requirements, risks and acceptance criteria |
| 18 | `BUSINESS_DECISIONS_REQUIRED.md` | Decisions only the business owner can make (separated from technical decisions) |
| 19 | `RISKS_AND_DEPENDENCIES.md` | Risk register and dependency graph |
| 20 | `PHASE_2_FINAL_REPORT.md` | Executive summary, readiness verdict, Git status |

## 4. How to read this package

1. Start with `PHASE_2_FINAL_REPORT.md`.
2. Read `BUSINESS_DECISIONS_REQUIRED.md` — several workstreams are blocked on owner decisions.
3. For implementation, use `IMPLEMENTATION_BLUEPRINT.md` with `CMS_GAP_ANALYSIS.md`, `DESIGN_TO_CMS_MAPPING.md` and `SEO_PRESERVATION_PLAN.md`.
4. For visual detail, use the Phase 1 `PAGE_BY_PAGE_ANALYSIS.md`, `DESIGN_SYSTEM.md` and screenshots.

## 5. Legend

| Tag | Meaning |
|---|---|
| **Verified (source)** | Read from the original repository's source code |
| **Verified (data)** | Observed in the local database via read-only query |
| **Phase 1** | Taken from the Phase 1 design documentation |
| **Unknown** | Could not be verified in this phase |
| **BD-nn** | Business decision (see `BUSINESS_DECISIONS_REQUIRED.md`) |
| **GAP-nn** | CMS gap (see `CMS_GAP_ANALYSIS.md`) |
| **WS-n** | Implementation workstream (see `IMPLEMENTATION_BLUEPRINT.md`) |
| **R2-nn** | Phase 2 risk (see `RISKS_AND_DEPENDENCIES.md`) |

## 6. Method

- Read all 15 Phase 1 documents in full; spot-checked screenshots (`home--desktop--first-viewport.png`, `service-ai--desktop--seg01.png`).
- Read the original repository's top-level docs, `docs/FEATURES.md`, all content models, CMS/SEO/inquiry/careers views and serializers, the SEO engine, redirects, robots, signals, URL configuration, settings (names only), seed command, frontend routing, data layer, SEO component, layout, home page, forms, CMS resource definitions, page editor and field editors.
- Queried `backend/db.sqlite3` in SQLite **read-only immutable** mode (`file:…?mode=ro&immutable=1`) using a script placed in the session scratchpad; no Django command was run against the database.
- Captured `git status --porcelain` before starting and compared it after finishing.
- No server, build, test runner or migration command was executed.
