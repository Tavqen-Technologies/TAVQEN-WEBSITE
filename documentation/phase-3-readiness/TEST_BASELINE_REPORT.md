# Test and Build Baseline Report

**Date:** 2026-11-30 · Working tree as found (48 modified + untracked files, no changes made).
**Environment:** Windows 11, Python 3.14.3 (`backend/.venv`), Django 6.0.10, SQLite library 3.50.4, Node 24.14.1, npm 11.11.0, Playwright 1.65.1 (Chromium installed).

No existing failure was fixed.

---

## 1. Test configuration inspected before running

| Suite | Command | Database | Files written | Safe? |
|---|---|---|---|---|
| Django tests | `python manage.py test apps` | Django creates a **separate in-memory SQLite test DB** (no `TEST.NAME` configured); never opens `db.sqlite3` for test data | Suites `core`, `client_portal`, `proposals`, `core/test_access` override `MEDIA_ROOT`/`PRIVATE_MEDIA_ROOT` with temp dirs | Yes — additionally run with `SQLITE_PATH`, `MEDIA_ROOT`, `PRIVATE_MEDIA_ROOT`, `LOG_DIR` pointed at a scratch folder (process environment only) |
| Migration checks | `makemigrations --check --dry-run`, `showmigrations`, `migrate --plan`, `check` | Ran against a **scratch copy of the verified backup** via `SQLITE_PATH` | None in repo | Yes (no migration applied) |
| Type check | `npx tsc -b` | — | `noEmit: true`; only `node_modules/.tmp/*.tsbuildinfo` | Yes |
| Lint | `npx oxlint src` | — | none | Yes |
| Unit tests | `npx vitest run` | jsdom + mocked API | none | Yes |
| Build | `npx vite build --outDir <scratchpad>/build-dist --emptyOutDir` | — | output **outside the repo** (`website/dist` left untouched, verified by timestamp) | Yes |
| E2E | `npx playwright test` | `e2e/start-backend.mjs` creates a **fresh isolated SQLite DB + media in `website/e2e/.state/`** (git-ignored; harness deletes and recreates it by design; previous contents copied to the scratchpad first), runs Django on :8001 and Vite on :5174 | `e2e/.state/`, `playwright-report/`, `test-results/` (all git-ignored) | Yes — never touches `backend/db.sqlite3` |

`backend/db.sqlite3` SHA-256 prefix `a94f4a089b063733` was identical before and after every run.

## 2. Results

| # | Check | Command | Result | Pass | Fail | Skipped | Notes |
|---|---|---|---|---|---|---|---|
| 1 | Django system check | `manage.py check` | ✅ | — | 0 | — | "System check identified no issues (0 silenced)" |
| 2 | Migration consistency | `manage.py makemigrations --check --dry-run` | ✅ | — | — | — | "No changes detected" (models ↔ migrations in sync) |
| 3 | Applied/pending migrations | `manage.py showmigrations`, `migrate --plan` | ✅ | — | — | — | All applied; "No planned migration operations" |
| 4 | Django tests | `manage.py test apps -v 1` | ✅ | **217** | 0 | 0 | 18.6 s (26 s wall). Output contains expected `WARNING django.request` lines (400/403/404) from negative-path tests |
| 5 | TypeScript | `npx tsc -b` | ✅ | — | 0 errors | — | |
| 6 | Lint | `npx oxlint src` | ✅ (exit 0) | — | 0 errors | — | **99 warnings** (pre-existing), e.g. `react(only-export-components)` in `src/client/ui.tsx`, `react(set-state-in-effect)` in `src/admin/seo/SeoPageEditor.tsx:126`, `src/admin/pages/AdminPages.tsx:181` |
| 7 | Unit tests (run 1) | `npx vitest run` | ❌ | 50 | **1** | 0 | `src/test/app.test.tsx › routing › renders /careers with its own scene and hero` — `findByRole('heading', { level: 1, name: 'Hero careers' })` not found within the default 1 s |
| 7b | Unit tests (re-runs) | `npx vitest run src/test/app.test.tsx` ×2; full `npx vitest run` | ✅ | 22/22, 22/22, **51/51** | 0 | 0 | **Intermittent** — passes in isolation and on full re-run; lazy route + default `findBy` timeout under parallel load |
| 8 | Production build | `npx vite build --outDir <scratch>` | ✅ | — | — | — | Built in 5.65 s, no warnings; 54 assets, 5.9 MB total; entry `index-*.js` 426.19 kB (gzip 142.86 kB); `<!--seo:start-->` marker present in built `index.html` |
| 9 | E2E full suite | `npx playwright test` | ❌ | **36** | **3** | 1 did not run | 12.0 min (desktop + Pixel 7 projects) |
| 9b | E2E re-run of failing specs | `npx playwright test e2e/crm.spec.ts e2e/responsive.spec.ts` | ❌ | 5 | 2 | 1 did not run | 5.0 min |

## 3. E2E detail

### Passed (36 in full run)
- **CMS (admin.spec, 6/6):** bad credentials rejected; product draft stays private then publishes; FAQ edit/delete with confirmation; inquiries list + status update; editor permissions enforced in UI and API; super admin opens user management and media library.
- **Client portal (client-portal.spec, 9/9):** staff prepare engagement; client accepts invitation; project timeline/attachments; approval cycle; support ticket with attachment, reply, close/reopen; invoice detail + PDF; activity/notifications; organization isolation; no phone overflow.
- **Public site (public.spec, 14/14):** all 7 routes load with their 3D scene; static fallback without WebGL; primary navigation; home shows 8 seeded services and honest empty states; **server injects SEO metadata into index**; **contact form submits to the server**; **general application with résumé upload**; unknown routes show 404.
- **SEO workflow (seo-workflow.spec, 3/3):** dashboard, verified resolution and task review cycle; reports/internal linking/search performance; no phone overflow.
- **Responsive (responsive.spec):** mobile navigation; no overflow at 360, 390, 768 px.

### Failed

| Test | Run 1 | Re-run | Classification | Evidence |
|---|---|---|---|---|
| `crm.spec.ts:14` "a website inquiry becomes a lead that staff work through to a sent proposal, which the client accepts" | ❌ | ❌ | **Existing reproducible failure** | Steps through inquiry → lead → proposal → send pass (line 96: staff signed out). At line 98 the public proposal page (`/proposal/:token`) stays on **"Loading proposal"** for 30 s; the Django log shows `GET /api/v1/proposal-access/<token>/ 200`. Root cause **not confirmed** (candidate: `ProposalViewPage.tsx` query/response contract or proxy). The dependent serial test ("did not run") is the remainder of this flow |
| `responsive.spec.ts:19` "no horizontal overflow at 1024px" | ❌ | ❌ | **Intermittent timeout** (environment/performance) | `page.goto` exceeded the 60 s test timeout (run 1: `/admin/login`; re-run: `/contact`) while iterating all routes on the Vite dev server with SwiftShader WebGL |
| `responsive.spec.ts:19` "no horizontal overflow at 1440px" | ❌ | ✅ | **Intermittent timeout** | Passed on re-run |

### Console warnings observed during e2e (pre-existing)
- `Check the render method of 'svg'. It was passed a child from BuildFallback` — React missing-key warning in `components/three/fallbacks.tsx` (BuildFallback).
- `3D asset failed to load; continuing without it. Error: Could not load /models/gaming-console/…` — handled gracefully by the scene loader.

## 4. Existing failures summary (not fixed)

| ID | Failure | Severity | Affects redesign? |
|---|---|---|---|
| T-1 | Public proposal acceptance page stuck loading in e2e (reproducible) | **High** (client-facing proposal acceptance) | No direct overlap, but must be resolved or explicitly accepted before baseline sign-off; the redesign must not be blamed for it later |
| T-2 | Unit test `/careers` heading — intermittent timeout | Low | Yes — routing tests will be edited during redesign; increase `findBy` timeout or await lazy chunk |
| T-3 | Responsive e2e 1024/1440 — intermittent timeout | Low/Medium | Yes — responsive suite is the redesign's regression net; needs a larger timeout or a production-build server (`playwright.preview.config.ts` exists) |
| T-4 | 99 lint warnings | Low | No |
| T-5 | React key warning in BuildFallback | Low | No (3D removed later per BD-14) |

## 5. Logs

Full logs are in the session scratchpad (not in the repository): `django-tests.log`, `tsc.log`, `lint.log`, `vitest.log`, `vitest2.log`, `build.log`, `e2e.log`, `e2e-rerun.log`. Playwright traces for failures: `website/test-results/` (git-ignored), HTML report: `website/playwright-report/` (git-ignored).
