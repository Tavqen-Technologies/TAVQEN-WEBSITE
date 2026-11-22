# Project progress

_Last updated: 2026-11-22_

**State: implemented and tested locally; deployment-ready; not deployed.**

## Milestones

| # | Milestone | Status |
| --- | --- | --- |
| M1 | Repository audit & foundation | ✅ Repo was empty (empty `backend/`, `website/`, empty README). Fresh monorepo created. |
| M2 | Brand & design system | ✅ Tokens, typography (self-hosted Manrope/Inter), component library |
| M3 | Seven public pages + detail pages | ✅ Home, What We Build, Products (+detail), Projects (+detail), About, Careers (+job detail), Contact; legal pages; 404 |
| M4 | Seven unique 3D scenes | ✅ Lazy, visibility-paused, device-tiered, with static fallbacks and error boundary |
| M5 | Motion system | ✅ GSAP (headline reveals, scroll-scrubbed timeline), Framer Motion (transitions, menus, cards, filters, modals), reduced-motion support |
| M6 | Django backend & SQLite | ✅ 11 apps, 23 models, migrations, indexes/constraints, WAL |
| M7 | Custom CMS | ✅ React dashboard at `/admin/`: 20 modules, roles, publishing workflow, media library, audit log |
| M8 | API integration & forms | ✅ Inquiry + application forms (server validation, honeypot, throttling, optional SMTP) |
| M9 | Responsive | ✅ Verified 360–1440 px, no overflow (automated) |
| M10 | Security, SEO, a11y, performance | ✅ See results below |
| M11 | Automated tests | ✅ Backend, unit, end-to-end |
| M12 | Deployment preparation | ✅ Nginx, Gunicorn, systemd, backup/restore/deploy scripts, docs |

## Verification results (actually run, 2026-11-22, Windows 11, Python 3.14, Node 24)

| Check | Result |
| --- | --- |
| Backend tests `manage.py test apps` | **64 passed** |
| Frontend unit tests `npm test` | **22 passed** |
| End-to-end `npm run test:e2e` | **26 passed** (desktop + Pixel 7 projects) |
| `tsc -b` | no errors |
| `npm run build` | success; entry ≈205 KB gzip, three.js (≈265 KB gzip) only in lazy scene chunk |
| `makemigrations --check` | no changes |
| `check --deploy` (production env) | 2 intentional warnings (HSTS subdomains / preload opt-ins) |
| OpenAPI schema `--validate` | 0 errors |
| Visual review | screenshots of all 7 pages at 1440 px and 390 px reviewed; all scenes render via WebGL; no console errors |

### Lighthouse 12 (production build via `vite preview`, no gzip, local backend)

| Page | Mobile perf | Desktop perf | Accessibility | Best practices | SEO | Mobile LCP / CLS / TBT |
| --- | --- | --- | --- | --- | --- | --- |
| Home | 89 | 87 | 100 | 100 | 100 | 3.0 s / 0.002 / 0 ms |
| Products | 84 | 85 | 100 | 100 | 100 | 3.1 s / 0 / 260 ms |
| About | 84 | 88 | 100 | 100 | 100 | 3.0 s / 0 / 250 ms |
| Contact | 83 | 88 | 100 | 100 | 100 | 3.4 s / 0.089 / 130 ms |

Mobile uses Lighthouse's simulated slow 4G + 4× CPU. Production Nginx adds gzip and immutable caching, which should improve these; not measured on a real server.

## Bugs found by testing and fixed
- Private résumé storage path was being baked into migrations (non-portable) → callable storage.
- CMS rejected blank optional fields (slug/URL) because model validators ran on empty strings → skip empties like Django does.
- Empty optional select values were sent on create → omitted so server defaults apply.
- `page` filter collided with pagination param on page sections → filter by `page__key`.
- Vendor chunk grouping forced three.js into the entry preload → removed manual chunks (mobile perf 23–41 → 83–89).
- Layout shift (CLS up to 0.40) → full-height route fallback, `main` min-height, fallback copy matching seed.
- Contrast failures → muted text token darkened, footer label opacities raised (a11y 96 → 100).
- Projects scene hidden by CSS position conflict; About hero layout rebalanced.

## External configuration still required
- Production domain, server, TLS certificate (placeholders `example.com`).
- `DJANGO_SECRET_KEY` and production `.env`.
- First super admin (`create_admin`).
- SMTP credentials (optional; forms work without them).
- Real content: products, projects, team, openings, contact details, social links, default social image.
- Privacy policy and terms: seeded as drafts with placeholder text — must be written (ideally with legal review), published, and their footer links activated in Navigation.
- Off-site backup destination.

## Known limitations / next steps
- Throttle counters are per Gunicorn worker (Nginx limits provide the global cap); add Redis if stricter limits are needed.
- No 2FA for CMS accounts; no antivirus scan of résumés.
- Rich text is plain paragraphs (blank-line separated) — a WYSIWYG editor could be added later.
- Optional dark theme not implemented (light theme is the mandated default).
- The 3D scenes use SwiftShader in headless tests; real-GPU frame-rate profiling on low-end phones has not been done.
- Lighthouse not yet run against the production Nginx deployment.

## How to resume
1. `cd backend && .venv/Scripts/python manage.py runserver` and `cd website && npm run dev`.
2. Run the three test suites (see TESTING.md) to confirm a green baseline.
3. Continue with "External configuration" above, then DEPLOYMENT.md.
