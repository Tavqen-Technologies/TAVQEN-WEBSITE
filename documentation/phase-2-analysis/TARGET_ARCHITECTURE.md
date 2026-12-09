# Target Architecture

The redesign is a **frontend re-skin and content-model extension of the existing system**. The Django backend, CMS, SEO engine, database, form pipeline, CRM, client portal and proposals remain the foundation. No new service, framework, CMS or SEO layer is introduced.

---

## 1. Current vs target (overview)

```mermaid
flowchart TB
  subgraph Current
    C1[React 19 SPA<br/>7 pages + details<br/>Ocean/Cyan theme, Manrope/Inter<br/>3D scenes] --> C2[/api/v1 public/]
    C3[React CMS /admin] --> C4[/api/v1/admin/]
    C2 & C4 --> C5[Django apps + SQLite]
    C6[spa_index + SEO engine] --> C5
  end
  subgraph Target
    T1[React 19 SPA<br/>same routes (+ service detail)<br/>new design-system components, design tokens scoped to public site<br/>GSAP sections] --> T2[/api/v1 public/<br/>+ additive fields]
    T3[React CMS /admin<br/>+ section item schemas, gallery for sections,<br/>new fields on existing modules] --> T4[/api/v1/admin/<br/>+ additive fields]
    T2 & T4 --> T5[Django apps + SQLite<br/>additive migrations]
    T6[spa_index + SEO engine<br/>+ service route kind] --> T5
  end
```

## 2. Target architecture diagram

```mermaid
flowchart LR
  subgraph Browser
    PUB[Public site<br/>PublicLayout → Navbar (capsule) / page / Footer]
    CMS[CMS /admin/*]
  end
  subgraph Frontend build (website/)
    DS[components/site/*<br/>design-system partials]
    SEC[components/sections/*<br/>page sections]
    PG[pages/public/*<br/>Home, About, WhatWeBuild, ServiceDetail★, Products, ProductDetail,<br/>Projects, ProjectDetail, Careers, JobDetail, Contact, Legal, NotFound]
    LIB[lib/ api, queries★, types★, contact, hooks]
    SEOC[Seo.tsx (unchanged)]
    ADM[admin/ resources★, fields★ (items schemas, section gallery), PagesEditor★]
  end
  subgraph Backend (backend/)
    API[DRF viewsets]
    CMSM[cms models★<br/>SiteSettings★ PageContent★ PageSection★ SectionMedia★ NavigationItem★]
    COL[services★ products★ projects★ careers★ inquiries(★BD-09) faqs legal media]
    ENG[seo.engine★ + redirects + robots + audit]
    SPA[spa_index]
  end
  PUB --> PG --> SEC --> DS
  PG --> LIB --> API
  PG --> SEOC --> API
  CMS --> ADM --> API
  API --> CMSM & COL
  SPA --> ENG --> CMSM & COL
```
★ = modified or new.

## 3. Layer-by-layer

### 3.1 Frontend architecture
- **Stays:** React 19, React Router 7 route table, `PublicLayout`, TanStack Query, `lib/api.ts`, `Seo.tsx`, forms logic (zod + RHF), `Disclosure` a11y patterns, `Reveal`, `useReducedMotion`, Toast/Modal.
- **New folders:** `components/site/` (Eyebrow, SectionHeading, Card, IconTile, Chip, StatusPill, IconButton, SegmentedFilter, StatStrip, ExploreLink, CTA banners, PhoneFrame, WindowFrame) and `components/sections/` (HeroShowcase, ServicesSticky, ProductRows, WorkTimeline, WhyPrinciples, HowSerpentine, FaqExplorer, ServicesShowcase, ServiceVisuals, FounderReasons, ProductsOrbit, EditorialTimeline, LifecycleStrip, WorkArcHub, CareersBoard, StartHero, Testimonials (feature-flagged by BD-02)).
- **New page:** `pages/public/ServiceDetailPage.tsx` at `what-we-build/:slug` (Option A).
- **Styling:** Tailwind v4 (already present). Add **design tokens under a distinct namespace** in `index.css @theme` (e.g. `--color-tq-blue #0088CC`, `--color-tq-cyan #00C4FF`, `--color-tq-cyan-bright #00D4FF`, `--color-tq-navy #0B132B`, `--color-tq-ice #E0F7FF`, design shadows, radii 16–40px) so the CMS keeps its current semantic tokens. Add an `xs` breakpoint (`--breakpoint-xs`) and an animation utility for enter/exit (local `@utility`/keyframes, or a plugin — a package decision for Phase 3). Fonts per BD-06.
- **Motion:** GSAP (`useGSAP`) for scroll-scrubbed timelines/serpentine/card deck; Framer for state transitions; every auto-advance has pause + reduced-motion stop; no global key listeners; no inertial wheel hijack (BD-18).
- **3D scenes:** removed from redesigned page compositions (design has none); `components/three` kept in the codebase until BD-14, then deleted in a cleanup change. Three.js already loads lazily, so leaving the module unused has no runtime cost.

### 3.2 Backend architecture
- Same apps, viewsets, permissions, audit. Additive fields/models per `CMS_GAP_ANALYSIS.md §4`.
- Serializers: public serializers expose new fields; admin serializers accept them; `ServicePublicSerializer` gains detail fields and `related_services`; `PageSectionPublicSerializer` gains `highlight`, `secondary_*`, `note`, `media`.
- `seed_site` gains new **section keys** (create-if-missing).

### 3.3 CMS architecture
- Generic resource engine unchanged; `resources.ts` gains new fields for Services/Products/Projects/Careers/Navigation/Settings.
- **Section item schemas:** a map `{"home/why": [{key:'title'},{key:'tag'},{key:'icon',type:'icon'},{key:'description',type:'textarea'},{key:'points',type:'lines'}], …}` consumed by the `items` Repeater (`fields.tsx`) via `PagesEditor` — default remains title/description.
- Section gallery: `SECTION_FIELDS` gains `media` (type `gallery`) for sections that declare it (e.g. `home/hero_showcase`).
- Optional Testimonials module (BD-02).

### 3.4 API communication
Unchanged protocol (JSON over `/api/v1`, session + CSRF for staff). All response changes are additive; no endpoint removed or renamed.

### 3.5 Content delivery
- Pages: `/pages/<key>/` (hero + keyed sections; Home also returns featured products/projects/services).
- Collections: `/services/`, `/services/<slug>/`, `/products/…`, `/projects/…`, `/careers/…`, `/faqs/`, `/legal/…`.
- Fallback copy in `lib/fallback.ts` updated to match the new seeded hero text (prevents layout shift).

### 3.6 Media delivery
`MediaAsset` URLs under `/media/library/…` served by Nginx; WebP optimisation on upload (existing). Design imagery enters only through the media library with alt text. Recommend responsive `sizes` via existing `MediaImage`.

### 3.7 SEO integration
Engine stays authoritative; additions: service route kind, `h1` with highlight, optional FAQPage/Service schema, optional sitemap toggle; alias redirects as CMS data. See `SEO_PRESERVATION_PLAN.md`.

### 3.8 Routing

| Route | Target |
|---|---|
| `/` | HomePage (redesigned) |
| `/about` | AboutPage (Company design) |
| `/what-we-build` | WhatWeBuildPage (Services design) |
| `/what-we-build/:slug` ★ | ServiceDetailPage |
| `/products`, `/products/:slug` | Products / ProductDetail (redesigned) |
| `/projects`, `/projects/:slug` | Projects (Our Work design) / ProjectDetail |
| `/careers`, `/careers/:slug` | Careers board / JobDetail |
| `/contact` | ContactPage (Start a Project design) |
| `/legal/:slug`, `*` | Legal / NotFound (restyled) |
| `/admin/*`, `/client/*`, `/proposal/:token` | Unchanged |

(Option B: rename paths as in `SEO_PRESERVATION_PLAN.md §4.3`.)

### 3.9 Authentication and permissions
Unchanged. New fields fall under existing resources (`pages`, `services`, `products`, `projects`, `careers`, `navigation`, `site_settings`). Only a Testimonials module would add a resource (`testimonials`, CONTENT actions) in `core/access.py` and `admin/access.ts`.

### 3.10 Deployment implications
- No Nginx change (all page paths already fall through to Django).
- Deployment = run additive migrations, `seed_site` (adds missing sections), build frontend, restart Gunicorn — the existing `deploy/scripts/deploy.sh` flow (to be confirmed in Phase 3).
- Keep `<!--seo:start-->/<!--seo:end-->` markers in `website/index.html`.
- Set `SEOGlobalSettings.canonical_domain` and `SITE_URL` for production.
- Back up DB before migrating (`backup_db`).

## 4. Component status matrix

| Component | Existing (untouched) | Modified | New | Remove later |
|---|---|---|---|---|
| Django apps `accounts`, `audit`, `crm`, `proposals`, `client_portal`, `team` | ✅ | | | |
| `media_library`, `faqs`, `legal` models | ✅ | | | |
| `cms` models | | ✅ (fields) | `SectionMedia`, (`Testimonial` if BD-02) | |
| `services`, `products`, `projects`, `careers` models | | ✅ (fields) | | |
| `inquiries` | | ◐ (BD-09) | | |
| `seo` engine / signals | | ✅ (service kind, h1) | | |
| `seo` redirects/robots/audit storage/workflow/bulk | ✅ | | | |
| `config/seo_views.py`, `config/urls.py`, `api_urls.py` | ✅ (api_urls only if testimonials) | | | |
| Nginx / Gunicorn / systemd | ✅ | | | |
| `PublicLayout`, `Seo`, `lib/api.ts` | ✅ | | | |
| `Navbar`, `Footer`, `Button`, `Field`, `Badge`, `SectionHeader`, `CtaBand` | | ✅ (variants/restyle) | | |
| Public pages | | ✅ (all) | `ServiceDetailPage` | |
| `components/site/*`, `components/sections/*` | | | ✅ | |
| `components/three/*`, `PageHero` scene usage | | | | ✅ after BD-14 |
| CMS `resources.ts`, `fields.tsx`, `PagesEditor.tsx`, `AdminPages.tsx` (settings) | | ✅ | (`Testimonials` resource if BD-02) | |
| CMS SEO, CRM, client, proposals screens | ✅ | | | |

## 5. Why not alternatives

| Alternative | Rejected because |
|---|---|
| Port the design repo (React 18 + custom router) wholesale | Loses routing, SEO, data layer, a11y, forms; duplicates content |
| Django-templates rewrite | Original frontend is React; SEO already server-rendered; large risk |
| Headless CMS / page builder | Existing CMS covers the need; violates "do not create another CMS" |
| Separate design-site deployment | Splits SEO, forms and content |
