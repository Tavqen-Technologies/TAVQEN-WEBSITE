# Original Repository Analysis

All facts are **Verified (source)** unless marked otherwise. Paths are relative to the repository root `D:\Tavqen_Website\tevqen_website\TAVQEN-WEBSITE`.

---

## 1. Repository layout

```
TAVQEN-WEBSITE/
├── backend/                 Django 6 + DRF API, CMS permissions, SQLite, management commands
│   ├── config/              settings.py, urls.py, api_urls.py (/api/v1), seo_views.py (robots, sitemap, SPA meta)
│   ├── apps/                15 Django apps (see BACKEND_ARCHITECTURE.md)
│   ├── media/               public uploads (MEDIA_ROOT) — library/2026/11/*
│   ├── private_media/       résumés, client-portal & proposal files (never public)
│   ├── logs/
│   ├── db.sqlite3           local database (git-ignored via backend/.gitignore; 8 dated backups: 1 tracked, 7 untracked)
│   └── requirements.txt
├── website/                 React 19 + TypeScript + Vite 8: public site, CMS, client portal, tests
│   ├── src/
│   │   ├── App.tsx          route table (public, /admin/*, /client/*, /proposal/:token)
│   │   ├── main.tsx
│   │   ├── index.css        Tailwind v4 entry + @theme design tokens
│   │   ├── lib/             api client, TanStack queries, types, hooks, fallback copy, contact deep links, brand geometry
│   │   ├── components/      ui/, layout/, motion/, content/, forms/, three/, proposal/
│   │   ├── pages/public/    11 public page modules + proposal view
│   │   ├── admin/           CMS (auth, layout, resource configs, field renderer, pages, seo/, crm/, clients/, proposals/)
│   │   ├── client/          client portal
│   │   └── test/            Vitest unit tests
│   ├── e2e/                 Playwright specs (+ .state/ with an e2e SQLite DB and media)
│   ├── public/              brand/, models/ (3D assets), favicon.svg, apple-touch-icon.png
│   ├── dist/                local production build output (git-ignored; served by Django/Nginx)
│   ├── scripts/             generate-brand-assets.mjs
│   ├── vite.config.ts, tsconfig*.json, playwright*.config.ts, package.json, package-lock.json
├── deploy/                  nginx/ (tavqen.conf, tavqen-proxy.conf), gunicorn.conf.py, systemd/ (app, backup, crm timers), scripts/ (deploy, backup, restore)
├── brand/reference/         original logo references used to trace the TQ mark
├── docs/                    FEATURES.md, SEO_ENGINE_USER_MANUAL.md/.pdf, CLIENT_PORTAL.md, CRM_AND_PROPOSALS.md, STAFF_PERMISSIONS.md, 3D_ASSET_CREDITS.md, images/, tools/
└── *.md                     README, ARCHITECTURE, DATABASE, API_DOCUMENTATION, DEPLOYMENT, ENVIRONMENT, SECURITY, TESTING, PROJECT_PROGRESS
```

There is **no** separate Django-templates frontend: the only Django templates are e-mail templates in `apps/client_portal/templates/` and `apps/proposals/templates/`. The public website and the CMS are the same React build.

## 2. Architecture overview

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| N[Nginx]
  N -->|/assets/* immutable| D[(website/dist)]
  N -->|/media/*| M[(MEDIA_ROOT)]
  N -->|/static/*| S[(STATIC_ROOT)]
  N -->|/api/*, /robots.txt, /sitemap.xml, /django-admin/| G[Gunicorn → Django]
  N -->|every other path @spa| G
  G --> RM[RedirectMiddleware<br/>apps.seo.redirects]
  RM -->|301/302/410| B
  RM --> U[config/urls.py]
  U -->|/api/v1/*| API[DRF viewsets<br/>public + admin]
  U -->|/robots.txt, /sitemap.xml| SEOV[config/seo_views.py]
  U -->|catch-all| SPA[spa_index → dist/index.html<br/>with SEO tags injected]
  API --> ORM[(Django ORM → SQLite WAL)]
  SEOV --> ENG[apps.seo.engine]
  SPA --> ENG
  ENG --> ORM
  API --> PM[(private_media)]
  B -->|React app boots| R[React Router 7]
  R -->|TanStack Query| API
  R -->|/admin/*| CMS[React CMS]
  CMS -->|/api/v1/admin/*| API
```

### 2.1 How the parts communicate

1. **First request for a page** (e.g. `/products/tavqen-pdf`): Nginx `try_files $uri @spa` → Django. `RedirectMiddleware` checks CMS redirect rules. If none, the catch-all `spa_index` reads `website/dist/index.html`, asks `apps.seo.views.resolve_public(path)` for metadata and replaces the block between `<!--seo:start-->` and `<!--seo:end-->` with `<title>`, description, canonical, robots, OG, Twitter, verification and JSON-LD tags (all marked `data-seo="server"`). Unknown/unpublished paths get **HTTP 404**.
2. **React boots** (`main.tsx` → `App.tsx`): React Router renders `PublicLayout` (Navbar, animated `<main>`, Footer) and the page component. Pages fetch content with TanStack Query from `/api/v1/*`.
3. **In-app navigation**: the `Seo` component calls `/api/v1/seo/resolve/?path=…` and renders tags via React 19 head hoisting, removing the server copies.
4. **CMS**: `/admin/*` loads the lazily-split `AdminApp`; authenticated with Django session cookie + CSRF against `/api/v1/auth/*` and `/api/v1/admin/*`.
5. **Forms**: `/api/v1/inquiries/` and `/api/v1/applications/` (unauthenticated, throttled, honeypot) store submissions, create CRM leads (inquiries) and send e-mail on commit if SMTP is configured.

## 3. Technology inventory

### 3.1 Backend (`backend/requirements.txt`)

| Package | Version |
|---|---|
| Django | 6.0.10 |
| djangorestframework | 3.18.3 |
| drf-spectacular | 0.30.0 |
| django-filter | 26.2 |
| django-cors-headers | 4.9.0 |
| pillow | 13.0.0 |
| python-dotenv | 1.2.4 |
| reportlab | 5.1.0 (proposal/invoice PDFs) |
| gunicorn | 27.0.1 |

Python 3.12+ (developed on 3.14, per `README.md`; `.venv` present in `backend/`).

### 3.2 Frontend (`website/package.json`)

| Area | Package | Declared |
|---|---|---|
| UI | react / react-dom | ^19.3.1 |
| Routing | react-router-dom | ^7.18.6 |
| Data | @tanstack/react-query | ^5.108.2 |
| Forms | react-hook-form, zod, @hookform/resolvers | ^7.92.0, ^4.6.7, ^7.0.8 |
| Motion | framer-motion ^14.14.0, gsap ^3.15.1, @gsap/react ^2.1.2 | |
| 3D | three ^0.187.0, @react-three/fiber ^9.8.2, @react-three/drei ^10.7.9 | |
| Fonts | @fontsource-variable/manrope, @fontsource-variable/inter | ^5.3.0 |
| CSS | tailwindcss ^4.3.5 + @tailwindcss/vite | dev |
| Build | vite ^8.3.6, @vitejs/plugin-react ^6.1.2, typescript ~7.0.2 | dev |
| Tests | vitest ^5.1.1, @testing-library/*, jsdom, @playwright/test ^1.65.1 | dev |
| Lint | oxlint ^1.90.0 | dev |

Scripts: `dev`, `build` (`tsc -b && vite build`), `preview`, `lint`, `typecheck`, `test`, `test:e2e`.

**Key compatibility finding for the redesign:** the original already uses **Tailwind v4** and **GSAP 3.15** — the two libraries that shape the Phase 1 design. Many Phase 1 class families that did *not* compile under the design repo's Tailwind 3.4 (`shadow-xs`, `shadow-2xs`, half-step spacing such as `px-4.5`, `py-18`, `backdrop-blur-xs`, `outline-hidden`) are native Tailwind v4 utilities. `xs:` still needs a custom breakpoint and `animate-in/fade-in/slide-in` need an animation utility (plugin or local `@utility`) — both are build-config decisions (see `TARGET_ARCHITECTURE.md`). Note that `--shadow-xs` is already redefined in `website/src/index.css` `@theme`, so naming collisions must be managed.

## 4. Configuration

### 4.1 Vite (`website/vite.config.ts`)
- Plugins: `react()`, `tailwindcss()`.
- Dev server :5173 and preview :4173 proxy `/api`, `/media`, `/sitemap.xml`, `/robots.txt`, `/django-admin`, `/static` to `VITE_BACKEND_URL` (default `http://127.0.0.1:8000`).
- Build target `es2022`, no sourcemaps, no manual chunks (deliberate, to keep three.js out of the entry).
- Vitest: jsdom, `src/test/setup.ts`.

### 4.2 Django (`backend/config/settings.py`) — environment variable **names only**
`DJANGO_ENV, DJANGO_DEBUG, DJANGO_SECRET_KEY, DJANGO_ALLOWED_HOSTS, DJANGO_TIME_ZONE, DJANGO_USE_X_FORWARDED_HOST, DJANGO_SECURE_SSL_REDIRECT, DJANGO_HSTS_SECONDS, DJANGO_HSTS_INCLUDE_SUBDOMAINS, DJANGO_HSTS_PRELOAD, SITE_URL, CORS_ALLOWED_ORIGINS, SQLITE_PATH, SQLITE_TIMEOUT, MEDIA_ROOT, PRIVATE_MEDIA_ROOT, STATIC_ROOT, FRONTEND_DIST, MEDIA_MAX_IMAGE_BYTES, RESUME_MAX_BYTES, EMAIL_BACKEND, EMAIL_HOST, EMAIL_PORT, EMAIL_HOST_USER, EMAIL_HOST_PASSWORD, EMAIL_USE_TLS, EMAIL_USE_SSL, DEFAULT_FROM_EMAIL, NOTIFY_EMAILS, SESSION_COOKIE_AGE, LOG_DIR, LOG_LEVEL, LOG_TO_FILE, THROTTLE_*` (anon, user, submissions, login, password reset, client portal, proposals), `CRM_TIME_ZONE, CLIENT_PORTAL_URL, CLIENT_*`.
No secret values were read into this documentation. `backend/.env.example` is modified in the working tree (pre-existing).

Relevant behaviour:
- `FRONTEND_DIST` defaults to `../website/dist` — Django serves the built `index.html` for every page route.
- `NOTIFY_EMAILS` (list) decides who receives inquiry/application notifications; falls back to `SiteSettings.contact_email` / `careers_email`.
- E-mail backend is console unless SMTP is configured (production branch selects SMTP).
- SQLite with `transaction_mode=IMMEDIATE`, WAL, `foreign_keys=ON`.

### 4.3 Middleware order
`SecurityMiddleware → apps.seo.redirects.RedirectMiddleware → CorsMiddleware → SessionMiddleware → CommonMiddleware → CsrfViewMiddleware → AuthenticationMiddleware → MessageMiddleware → XFrameOptionsMiddleware`.

## 5. Deployment configuration (`deploy/`)

| File | Role |
|---|---|
| `nginx/tavqen.conf` | HTTP→HTTPS (domain placeholder `example.com`); serves `website/dist` as root; `/assets/` immutable; `/media/` with script/HTML/SVG deny; rate-limited `/api/v1/inquiries/`, `/api/v1/applications/`, `/api/v1/auth/login/`, `/api/v1/proposal-access/`; `/api/`, `/django-admin/`, `/robots.txt`, `/sitemap.xml` proxied; `location / { try_files $uri @spa; }` → Django |
| `nginx/tavqen-proxy.conf` | Shared proxy headers |
| `gunicorn.conf.py` | Gunicorn settings |
| `systemd/tavqen.service`, `tavqen-backup.*`, `tavqen-crm.*` | App service; daily backup timer; CRM reminders timer (untracked) |
| `scripts/deploy.sh`, `backup.sh`, `restore.sh` | Deployment and backup |

Because every non-asset path already falls through to Django (`@spa`), **new public routes need no Nginx change**. They do need SEO-engine registration (see `SEO_ENGINE_ANALYSIS.md §4`).

`PROJECT_PROGRESS.md` (2026-11-22) states: *"implemented and tested locally; deployment-ready; not deployed."* No production database or live URL was available to this analysis (**Unknown**: whether the site has been deployed since).

## 6. Tests

| Suite | Location | Notes |
|---|---|---|
| Backend | `backend/apps/core/tests.py`, `core/test_access.py`, `seo/tests.py`, `crm/tests.py`, `crm/test_api.py`, `client_portal/tests.py`, `client_portal/test_phase2.py`, `proposals/tests.py` | `python manage.py test apps` |
| Frontend unit | `website/src/test/*.test.tsx` (app, seo, crm, client-portal, team-permissions) | `npm test` |
| E2E | `website/e2e/*.spec.ts` (public, responsive, admin, seo-workflow, crm, client-portal) | Playwright; `start-backend.mjs` spins up an isolated e2e DB in `e2e/.state/` |

Route strings such as `/what-we-build` are asserted in `backend/apps/core/tests.py`, `backend/apps/seo/tests.py`, `website/src/test/app.test.tsx`, `website/e2e/public.spec.ts` and `website/e2e/responsive.spec.ts` — any URL change must update these. Tests were **not run** in Phase 2 (last recorded results: 64 backend / 22 unit / 26 e2e passing on 2026-11-22, before the CRM/SEO/portal additions).

## 7. Git state (baseline, captured before Phase 2 began)

- Branch `main`; 3 commits (`1c71508 Initial commit`, `7e5489f Alll done`, `9e20eef Alll done 2`).
- **48 tracked files modified** and many **untracked** paths, including the entire `backend/apps/seo/`, `backend/apps/crm/`, `backend/apps/client_portal/`, `backend/apps/proposals/`, `website/src/admin/seo/`, `website/src/admin/crm/`, `website/src/client/`, migrations `cms/0003_page_seo_workflow.py`, `accounts/0002/0003`, `media_library/0002`, seven DB backups and new docs.
- Consequence: the SEO engine that must be preserved is **not yet committed**. See R2-01 and BD-13.

## 8. Strengths observed

- Clear separation: abstract publication workflow (`PublishableModel`), generic CMS viewset with audit and role guard, generic CMS resource configuration in the frontend.
- Honest-content safeguards built into code (verified-only download links, "results: verified outcomes only", no invented schema values, legal links hidden until published).
- Server-rendered SEO metadata from the same engine the CMS previews.
- Accessibility and performance work already done (reduced motion, focus management, AA contrast tokens, lazy 3D).
