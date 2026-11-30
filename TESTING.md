# Testing

Three layers, all runnable locally. Test databases are always isolated — nothing touches `backend/db.sqlite3`.

## 1. Backend — Django test runner (64 tests)

```bash
cd backend
python manage.py test apps            # in-memory SQLite, temp media folders
```

`apps/core/tests.py` covers:
- **Models**: unique slug generation, `published_at`, SiteSettings singleton, verified-download logic, role/staff derivation.
- **Public API**: drafts and archived records hidden (list + detail), preview restricted to CMS users, download links filtered, filters & search, unpublished case studies hidden, home payload, all 7 page keys, unpublished pages 404, navigation/settings/FAQs/team/careers, health check, confidential endpoints not public.
- **Seeding**: idempotent and non-destructive (edited content kept, deleted content not resurrected).
- **Submissions**: inquiry storage, validation, conditional rules, honeypot, **rate limiting (429)**; applications for general/specific/draft openings, résumé type + magic bytes + size, consent, résumé download restricted to admins.
- **Auth**: login requires CSRF, case-insensitive email, failed-login audit, **login throttling**, inactive users, password change & validation, reset flow with tokens, logout.
- **Permissions & CRUD**: admin create/publish/unpublish/update/delete with audit entries, JSON field validation, blank optional fields, editor restrictions (no publish, delete, live edits, submissions, settings writes), admins can't manage users, super-admin user management guards, inquiry read-only fields, real dashboard counts, categories & symmetrical relations, navigation URL validation, CRUD across FAQs/team/careers/services/legal/SEO.
- **Media**: WebP conversion, SVG/non-image/mismatched-content rejection, size limit, downscaling, replacement and deletion of files, attaching media/galleries to products.
- **SEO surfaces**: robots.txt, sitemap (published only), meta resolution, `index.html` meta injection.
- **Commands & migrations**: `backup_db` (verified, pruned), `create_admin`, `makemigrations --check`.

## 2. Frontend unit/integration — Vitest + React Testing Library (22 tests)

```bash
cd website
npm test
```

`src/test/app.test.tsx` renders the real router with a mocked `fetch`:
routing for all seven pages (each with its own scene element showing the static fallback in jsdom), 404, offline fallback copy, desktop + mobile navigation (Escape closes), product empty state, product search & lifecycle filter, product detail downloads, unknown product → 404, project type filter, inquiry form validation / submission / server-error mapping, application form résumé checks and multipart submission, admin login redirect and dashboard, editor UI restrictions, API client helpers.

## 3. End-to-end — Playwright (26 tests)

```bash
cd website
npx playwright install chromium       # once
npm run test:e2e
```

`playwright.config.ts` starts an **isolated backend** (`e2e/start-backend.mjs`: fresh SQLite + media under `website/e2e/.state/`, migrations, seed, test super admin + editor) on :8001 and Vite on :5174.

| Spec | Verifies |
| --- | --- |
| `public.spec.ts` | all 7 routes load with their own WebGL scene (canvas, exactly one per page, no page errors); `?webgl=0` static fallback; navigation; seeded services & honest empty states (draft product candidates never leak); robots/sitemap; contact form submission; application with résumé upload; 404 |
| `admin.spec.ts` | bad credentials; create product draft → private to anonymous visitors → publish → visible → unpublish → hidden; FAQ create/publish/delete with confirmation dialog; inquiry inbox status & notes; editor restrictions in UI **and** API (403 on submissions, users, publish, delete, creating published content); user management; media upload |
| `responsive.spec.ts` (Pixel 7) | mobile menu open/navigate/close; **no horizontal overflow** on 8 routes at 360, 390, 768, 1024 and 1440 px |

## Other checks

| Check | Command |
| --- | --- |
| Type-check | `npm run typecheck` |
| Production build | `npm run build` |
| Django deploy checks | `DJANGO_ENV=production DJANGO_SECRET_KEY=… DJANGO_ALLOWED_HOSTS=example.com python manage.py check --deploy` |
| OpenAPI schema validation | `python manage.py spectacular --file schema.yml --validate` |
| Lighthouse | build, `npx vite preview` (with backend running), then `npx lighthouse http://localhost:4173/ [--preset=desktop]` |

Latest results are recorded in [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md).

## CRM and proposals (Phase 1)

* Backend: `apps/crm/tests.py`, `apps/crm/test_api.py`, `apps/proposals/tests.py` (part of `manage.py test apps`).
* Frontend: `src/test/crm.test.tsx` (part of `npm test`).
* End to end: `e2e/crm.spec.ts` — the full journey from inquiry to an accepted proposal. It is most reliable against the production build:
  `npx playwright test -c playwright.preview.config.ts e2e/crm.spec.ts`.
  Known environment issue (also affects the existing responsive tests): late in a long Playwright session on Windows, browser requests to the Django development server can stall until the session ends. Running a spec on its own avoids it.

## Client Portal (Phase 2)

* Backend: `apps/client_portal/tests.py` (onboarding, isolation, permissions) and `apps/client_portal/test_phase2.py` (cross-organization IDOR on every new endpoint, activity contents, dashboard per capability, ticket transitions and reopen window, approval rounds/history, update attachments, invoice PDF access and content, reminders, support-team scope).
* Frontend: `src/test/client-portal.test.tsx` (dashboard per role, invoice detail, approval history + response, shared UI).
* End to end: `e2e/client-portal.spec.ts` - staff set-up through the API, client accepts the invitation, dashboard, project, approval rounds, support with attachment/close/reopen, invoice PDF, activity/notifications, another organization gets 404 everywhere, no horizontal overflow at 360 px.
  `npx playwright test e2e/client-portal.spec.ts --project=desktop`

## SEO workspace (Phase 3)

* Backend: `apps/seo/tests.py` — public metadata, robots.txt and sitemap unchanged by workspace activity; overview keeps existing keys; completeness; resolve refused while a finding is still detected and accepted once fixed; ignore needs a reason; task workflow and permissions (publisher vs. editor vs. no SEO access); completing a task leaves the finding open; Search Console period comparison and CTR opportunities; internal linking; period report and CSV.
* Frontend: `src/test/seo.test.tsx`.
* End to end: `e2e/seo-workflow.spec.ts` (audit → refused resolve → task from finding → review → complete; reports CSV; links; no overflow at 360 px).

