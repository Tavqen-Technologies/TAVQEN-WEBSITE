# Architecture

## Overview

```
Browser ──HTTPS──▶ Nginx ──┬─ /assets/*, favicon …  → website/dist (immutable cache)
                           ├─ /media/*              → MEDIA_ROOT (public images only)
                           ├─ /static/*             → STATIC_ROOT (Django admin, API docs)
                           └─ /api, /robots.txt, /sitemap.xml, every page route
                                                    → Gunicorn → Django
Django ── ORM ──▶ SQLite (WAL) on persistent disk
       └─ private_media/ (résumés, served only through an authenticated endpoint)
```

Page routes (`/`, `/products/foo`, …) are rendered by Django's `spa_index` view, which returns the built `index.html` with **per-route `<title>`, description, canonical and Open Graph tags** resolved from the CMS. Crawlers and social previews therefore see real metadata without executing JavaScript; the React app then takes over and keeps tags updated client-side (React 19 head hoisting).

## Frontend — `website/`

React 19, TypeScript (strict), Vite, Tailwind CSS v4, React Router 7, TanStack Query, React Hook Form + Zod, Framer Motion, GSAP + ScrollTrigger, Three.js + React Three Fiber + Drei. Fonts (Manrope, Inter) are self-hosted via Fontsource.

```
src/
├── App.tsx                  routes; every page except Home is lazy-loaded
├── index.css                design tokens (@theme), base styles, utilities
├── lib/                     api client (CSRF, error envelope), queries, types, hooks, fallback copy
├── components/
│   ├── ui/                  Button, Field set, Modal/ConfirmDialog, Toast, States, Navigation (breadcrumbs, pagination, search, filters), Icon
│   ├── layout/              Navbar (+ mobile menu), Footer, PublicLayout, Seo, Logo
│   ├── motion/              Reveal, ImageReveal, SplitHeading (GSAP), Magnetic
│   ├── content/             section blocks, cards (product/project/team/job), Gallery
│   ├── forms/               InquiryForm, ApplicationForm
│   └── three/               SceneFrame, common stage, fallbacks, scenes/* (7)
├── pages/public/            7 pages + product/project/job detail, legal, 404
└── admin/                   CMS: auth, layout, resource configs, field renderer, pages
```

### Design system
**Pure light theme** for the public site and the CMS alike — no dark sections, footers or sidebars. Brand: Ocean Blue `#1261A0`, Electric Cyan `#00CFE8`, Ice Blue `#EAF4F8`; surfaces white `#FFFFFF`, `#F4F8FA` (alternate bands, footer, CMS background), `#EAF4F8` / `#E8FAFC` (highlighted surfaces); text `#17212B` / `#52616D` / `#66757F` (`#84929D` for placeholders only). All tokens live in `src/index.css` (`@theme`). Components only use **semantic** tokens (`canvas`, `mist`, `paper`, `raised`, `ink`/`ink-2`/`ink-3`, `muted`, `accent` (ocean: buttons, links, active nav), `accent-soft`, `highlight`/`focus` (cyan: indicators, decorative lines, focus ring), `cyan-soft`, `line`, `scrim`, status + `*-soft`). Cyan is never used for text (1.8:1 on white). All text pairs meet WCAG AA (ratios noted in `index.css`). Type: Manrope (display) / Inter (body) with fluid `clamp()` sizes; spacing rhythm via `.section`, `.section-sm`, `.hero-pad`.

**Logo.** The TQ mark's geometry lives in `src/lib/brand.ts` (traced from `brand/reference/`). It drives the React `LogoMark`/`Wordmark`, the 3D Home scene (extruded with three's `SVGLoader`), the static fallbacks, and every file in `public/brand/` + `favicon.svg` + `apple-touch-icon.png`, regenerated with `node scripts/generate-brand-assets.mjs`.

**Layout patterns for less scrolling.** `PageHero` (compact split hero), `Tabs`/`AccordionItem` (`components/ui/Disclosure.tsx`, WAI-ARIA) — used for the What We Build service explorer (vertical tabs ≥1024 px, accordion below; `#slug` deep links select a service) and FAQs.

### Motion
- **GSAP**: hero headline word reveals (`SplitHeading`), scroll-scrubbed process timeline on Home (ScrollTrigger).
- **Framer Motion**: page transitions, nav active pill, mobile menu, cards, filters (layout animations), modals, toasts, magnetic buttons.
- **CSS**: hovers, focus, ticker.
All motion respects `prefers-reduced-motion` (animations disabled, scenes render a still pose).

### 3D system
`SceneFrame` hosts each page's scene and is responsible for performance and resilience:

| Concern | Implementation |
| --- | --- |
| Code splitting | each scene is a dynamic import; three.js is a lazy shared chunk, never on the entry path |
| Deferral | mounts after `window.load` + idle; low-power devices wait for first interaction or 5 s |
| Visibility | IntersectionObserver + Page Visibility → `frameloop="never"` when offscreen/hidden |
| Device tiers | mobile / ≤4 cores / ≤4 GB → no shadow maps, DPR ≤1.25, no MSAA, single-frame contact shadows |
| Fallback | static SVG composition per scene: while loading, without WebGL, with `?webgl=0`, or on error (error boundary) |
| Lighting | local `Environment` built from Lightformers (no HDR download; its mid-tone background only feeds reflections so colours don't wash out on white) + hemisphere + key light + subtle cyan accent light + soft blue-tinted contact shadows; shared materials in `common.tsx`: white porcelain, soft grey, silver, ocean, deep ocean, cyan |
| Interaction | pointer parallax, hover reactions, scroll progress ref fed into frame loops |

The seven compositions: **Home** — the TQ mark extruded from the logo geometry (cyan T and arc, silver ring, ice tail passing over the ring); **What We Build** — capability lattice of eight modules with travelling signal pulses; **Products** — abstract laptop/tablet/phone floating over a plinth; **Projects** — architectural colonnade of portal frames the camera dollies through on scroll; **About** — six distinct forms orbiting and gathering into a balanced cluster; **Careers** — ascending spiral of steps with a climbing sphere; **Contact** — two forms joined by an arc carrying a pulse, with ripples.

### Data flow
TanStack Query fetches CMS content (`lib/queries.ts`). If the API is unreachable, pages render built-in hero copy (`lib/fallback.ts`, identical to the seed so there is no layout shift). Lists use URL search params for filters/search/pagination (shareable URLs). `?preview=1` lets signed-in CMS users view drafts on the real page.

## Backend — `backend/`

Django 6, Django REST Framework, drf-spectacular, django-filter, Pillow.

```
config/        settings (env-driven), urls, api_urls (/api/v1), seo_views (robots, sitemap, SPA meta)
apps/
├── core/        abstract models (timestamps, publication workflow, slugs, SEO), permissions,
│                CMS base viewsets (audit, editor guard, publish/unpublish/archive), throttles,
│                validators, backup_db command, the test suite
├── accounts/    email-login User with role (SUPER_ADMIN / ADMIN / EDITOR), auth API, create_admin
├── audit/       AuditLog + record() helper
├── media_library/ MediaAsset, image validation & WebP optimisation
├── cms/         SiteSettings, NavigationItem, PageContent, PageSection, FAQ, LegalPage, SEOSettings,
│                dashboard, seed_site command
├── services/ products/ projects/ team/ careers/ inquiries/
```

Key patterns:
- **`CmsModelViewSet`** — every CMS module: role permission, `created_by/updated_by`, audit entry per write (inside a transaction), editor publication guard, `POST …/{id}/publish|unpublish|archive/`.
- **`PublicReadOnlyViewSet`** — slug lookup, only `status=published`, `?preview=1` for CMS users.
- Submissions (`/inquiries/`, `/applications/`) are unauthenticated, throttled per IP, honeypot-protected, validated server-side, stored in SQLite, and notify by email via `transaction.on_commit` only if SMTP is configured.

## Roles

| Capability | Super admin | Admin | Editor |
| --- | :-: | :-: | :-: |
| Create / edit content (drafts) | ✓ | ✓ | ✓ |
| Edit published content | ✓ | ✓ | — |
| Publish / unpublish / archive | ✓ | ✓ | — |
| Delete content | ✓ | ✓ | — |
| Inquiries, applications, résumés, audit log | ✓ | ✓ | — |
| Site settings, navigation, SEO, legal, categories | ✓ | ✓ | read-only |
| Manage administrators | ✓ | — | — |

All enforced in Django (`apps/core/permissions.py`, `CmsModelViewSet._guard_publication`); the UI only mirrors them.
