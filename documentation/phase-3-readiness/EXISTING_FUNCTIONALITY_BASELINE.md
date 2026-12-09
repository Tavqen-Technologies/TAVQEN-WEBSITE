# Existing Functionality Baseline

Status of the original website **as found** (working tree with the uncommitted SEO/CRM/portal/proposals work), established from the test runs in `TEST_BASELINE_REPORT.md`. No functionality was modified.

Status: **Verified working** (automated test exercised it end-to-end or at API level) · **Partially working** · **Broken** (reproducible failure) · **Unverified** (not exercised in this baseline).

Backend test distribution (217): `core/tests.py` 64, `proposals/tests.py` 34, `crm/tests.py` 30, `crm/test_api.py` 26, `core/test_access.py` 18, `client_portal/tests.py` 17, `client_portal/test_phase2.py` 15, `seo/tests.py` 13.

---

| Area | Feature | Status | Evidence |
|---|---|---|---|
| **Public frontend** | All 7 pages render (`/`, `/what-we-build`, `/products`, `/projects`, `/about`, `/careers`, `/contact`) with 3D scene | Verified working | e2e `public.spec` ×7 |
| | 3D static fallback without WebGL | Verified working | e2e |
| | Primary navigation | Verified working | e2e desktop + mobile |
| | Home services list & honest empty states | Verified working | e2e |
| | Product/project/job detail pages | Verified working (unit/API) | vitest `app.test.tsx` (product detail, 404 for drafts), Django tests |
| | 404 page for unknown routes (+ HTTP 404 from server) | Verified working | e2e, Django tests |
| | Responsive: no horizontal overflow at 360/390/768 px | Verified working | e2e mobile project |
| | Responsive at 1024/1440 px | **Unverified** (intermittent timeouts, not overflow failures) | e2e T-3 |
| | Served build `website/dist` | **Stale** — built 2026-11-25 17:59, older than current source; a locally running Django serves the old bundle until rebuilt | file timestamp |
| | Console | Minor pre-existing warnings (React key in `BuildFallback`, 3D asset load fallback) | e2e WebServer log |
| **Django backend** | System checks, model/migration consistency | Verified working | `check`, `makemigrations --check` |
| | Public API (pages, services, products, projects, careers, FAQs, legal, settings, navigation) | Verified working | Django tests, e2e |
| | Draft preview for staff | Verified working | `core/tests.py` |
| **Authentication** | Staff login/logout, CSRF, bad-credential rejection, password reset | Verified working | `core/tests.py`, `core/test_access.py`, e2e admin |
| | Team roles & individual grants (UI + API enforcement) | Verified working | `test_access.py` (18), vitest `team-permissions.test.tsx`, e2e editor permissions |
| | Client portal authentication (invitation, login, reset, isolation) | Verified working | `client_portal/tests.py`, e2e |
| **CMS administration** | Product draft → publish, FAQ edit/delete, inquiries status, user management, media library | Verified working | e2e `admin.spec` 6/6 |
| | Pages & sections editor, featured products picker | Verified working (API + unit) | Django tests; e2e covers adjacent screens |
| | Audit log | Verified working (API) | Django tests |
| **SEO engine** | Server-injected metadata in `index.html` | Verified working | e2e "server injects SEO metadata" |
| | Resolve API, Page-SEO workflow, tasks review cycle, reports, internal links, search performance | Verified working | `seo/tests.py`, vitest `seo.test.tsx`, e2e `seo-workflow` 3/3 |
| | Sitemap, robots.txt, redirects | Verified working (backend) | `seo/tests.py`, `core/tests.py` |
| | 410 Gone rendering | Unverified (no dedicated test found) | — |
| **Forms** | Project inquiry submission (stored, validated, honeypot, throttle) | Verified working | e2e "contact form submits", `core/tests.py` |
| | Inquiry → CRM lead creation | Verified working (backend) | `crm/tests.py`, `crm/test_api.py` |
| | Job application with résumé upload + consent | Verified working | e2e "general application with résumé upload", `core/tests.py` |
| | Notification e-mails | **Unverified for real delivery** — console backend locally (no SMTP configured; `backend/.env` absent); logic covered by tests | — |
| **CRM** | Leads, activities, follow-ups, assignment, stats (API + UI) | Verified working | 56 backend tests, vitest `crm.test.tsx` |
| | Full flow inquiry → lead → proposal sent | Verified working up to staff send | e2e `crm.spec` (passes through line 96) |
| **Proposals** | Staff create/version/approve/send, pricing, PDF, token links | Verified working (backend) | `proposals/tests.py` (34) |
| | **Public proposal page `/proposal/:token` — client accept** | **Broken in e2e (reproducible ×2)** — page stays on "Loading proposal" although `GET /api/v1/proposal-access/<token>/` returns 200; root cause unconfirmed | e2e `crm.spec:98` (T-1) |
| **Client portal** | Engagement setup, dashboard, project timeline, approvals, support with attachments, invoices + PDF, activity/notifications, org isolation, phone layout | Verified working | e2e 9/9, 32 backend tests, vitest `client-portal.test.tsx` |
| **Media handling** | Upload validation/optimisation, alt text, decorative flag, private résumé storage & download | Verified working | `core/tests.py` (temp media dirs), e2e media library |
| **Existing routing** | React routes incl. `/admin/*`, `/client/*`, `/proposal/:token`; server catch-all with SEO | Verified working (except T-1 page) | e2e + unit |
| **Deployment** | Nginx/Gunicorn/systemd configs | Unverified (no deployment executed; site reported not deployed) | — |

## Summary

| Status | Areas |
|---|---|
| Verified working | Public pages, navigation, 404, auth & permissions, CMS core, SEO engine, inquiry & application forms, CRM, client portal, media, proposals backend |
| Partially working | CRM → proposal end-to-end flow (fails at the public acceptance page) |
| Broken | Public proposal acceptance page in the browser (T-1) |
| Unverified | Real e-mail delivery, 410 rendering, desktop-width responsive checks (timeouts), deployment |
| Stale artifact | `website/dist` (rebuild needed before manual browser review through Django) |
