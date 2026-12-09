# Frontend Current State

All facts **Verified (source)** from `website/`.

---

## 1. Framework and versions

| Concern | Technology |
|---|---|
| UI | React ^19.3.1 (function components, hooks; React 19 `<title>/<meta>` hoisting used for SEO) |
| Language | TypeScript ~7.0.2 strict (`tsc -b`) |
| Build | Vite ^8.3.6 with `@vitejs/plugin-react` and `@tailwindcss/vite` |
| Routing | react-router-dom ^7 (`BrowserRouter`, nested routes, `NavLink`, `useParams`, `useLocation`) |
| Data | @tanstack/react-query ^5 (`lib/queries.ts`), `lib/api.ts` fetch wrapper (CSRF, error envelope) |
| Forms | react-hook-form + zod |
| CSS | Tailwind CSS **v4** (`@import 'tailwindcss'` + `@theme` tokens in `src/index.css`), utility classes + a few `@layer components` classes (`.surface`, `.section`, `.container-page`, `.eyebrow`, `.text-display-*`, `.grid-lines`, `.hero-glow`) |
| Fonts | Manrope (display) + Inter (body), self-hosted via Fontsource |
| Motion | Framer Motion (page transition, nav pill, menus, reveals), GSAP + ScrollTrigger (`SplitHeading`, Home approach timeline) |
| 3D | three / R3F / drei behind `SceneFrame` (lazy, visibility-paused, device-tiered, SVG fallbacks) |
| Tests | Vitest + Testing Library; Playwright e2e |

## 2. Entry points and routing

- `index.html` contains `<!--seo:start--> … <!--seo:end-->` placeholder tags (replaced server-side) and `#root`.
- `src/main.tsx` → `App.tsx` (`QueryClientProvider` → `ToastProvider` → `BrowserRouter` → `AppRoutes`).

| Route | Component | Chunk |
|---|---|---|
| `/admin/*` | `admin/AdminApp` | lazy |
| `/client/*` | `client/ClientApp` | lazy |
| `/proposal/:token` | `pages/public/ProposalViewPage` (no chrome, noindex) | lazy |
| `/` (index, inside `PublicLayout`) | `HomePage` | eager |
| `/what-we-build` | `WhatWeBuildPage` | lazy |
| `/products` | `ProductsPage` | lazy |
| `/products/:slug` | `ProductDetailPage` | lazy |
| `/projects` | `ProjectsPage` | lazy |
| `/projects/:slug` | `ProjectDetailPage` | lazy |
| `/about` | `AboutPage` | lazy |
| `/careers` | `CareersPage` | lazy |
| `/careers/:slug` | `JobDetailPage` | lazy |
| `/contact` | `ContactPage` | lazy |
| `/legal/:slug` | `LegalPage` | lazy |
| `*` | `NotFoundPage` (Seo noindex; server also returns 404) | lazy |

Detail pages read `:slug` with `useParams` and refetch on change — the Phase 1 "product→product stale content" defect cannot occur here.

## 3. Layout

`components/layout/PublicLayout.tsx`: skip link → `ScrollManager` (hash scroll or scroll-to-top on route change) → `Navbar` → `motion.main#main` (keyed by pathname, fade/slide, reduced-motion aware) with `Suspense` full-height fallback → `Footer`.

| Component | Behaviour | CMS-driven |
|---|---|---|
| `Navbar` | Fixed full-width bar (hides on scroll down, shows on scroll up), desktop row ≥68rem, drawer below with focus trap/Escape/scroll lock; active indicator via Framer `layoutId`; CTA = the `/contact` nav item (label "Contact us" unless renamed) | Header links from `/navigation/` (`DEFAULT_NAV` fallback); logo name from `site_name` |
| `Footer` | Brand column (wordmark, `footer_text`, "Accepting new projects" pill when `accepting_projects`), footer groups, contact column (email/phone/address/"Start a project"), social icons, legal row (published legal pages only) | Fully CMS-driven with defaults |
| `Seo` | See `SEO_ENGINE_ANALYSIS.md §6` | resolve API |
| `Logo` / `Wordmark` | TQ mark from `lib/brand.ts` geometry (SVG) | name from settings |

## 4. Component library

| Folder | Components |
|---|---|
| `components/ui` | `Button`, `LinkButton`, `TextLink`, `buttonClass`; `Field` (`TextField`, `TextAreaField`, `SelectField`, `CheckboxField`, `SegmentedField`, `FieldWrapper`); `Modal`, `ConfirmDialog`; `Toast`; `States` (`Spinner`, `BrandLoader`, `Skeleton`, `CardSkeletons`, `EmptyState`, `ErrorState`, `Badge`); `Navigation` (`Breadcrumbs`, `Pagination`, `SearchInput`, `FilterChips`); `Disclosure` (`AccordionItem`, `Tabs`, `TabPanel` — WAI-ARIA); `Icon` (internal icon set by name); `SocialIcon` (`SocialLinks`, `BrandIcon`) |
| `components/content` | `blocks.tsx`: `sec()`, `RichText` (blank-line paragraphs), `SectionHeader` (eyebrow/title/body/action; align left/center/split), `PageHero` (compact split hero with optional 3D scene), `RingArt`, `CtaBand`, `NumberedList`, `TagList`; `cards.tsx`: `MediaImage`, `ProductCard`, `ProjectCard`, `WorkRow`, `TeamCard`, `JobRow`, `lifecycleTone`, `kindStyle`; `Gallery.tsx` |
| `components/forms` | `InquiryForm` (inquiry type segmented control, project types, USD budgets, timelines, preferred contact, honeypot; success state with reference), `ApplicationForm` (opening select, résumé upload, consent) |
| `components/motion` | `Reveal`, `ImageReveal`, `SplitHeading` (GSAP word reveal), `Magnetic` |
| `components/three` | `SceneFrame`, `fallbacks`, `common`, `geometry`, `textures`, `models/*`, `scenes/*` (Home, Build, Products, Projects, About, Careers, Contact) |

## 5. Pages and their data

| Page | Data sources | Section keys read (`sec(page, key)`) | Notable UI |
|---|---|---|---|
| Home | `/pages/home/` (incl. `featured_products`, `featured_projects`, `services`) | `intro`, `studio`, `product_company`, `what_we_build`, `featured_products`, `featured_projects`, `approach`, `capabilities`, `philosophy`, `cta` | 3D TQ scene hero, "Where would you like to start?" route grid (hard-coded), service list → `/what-we-build#slug`, products/projects columns, GSAP approach timeline, capability grid, CTA band |
| What We Build | `/pages/what-we-build/`, `/services/` | `overview`, `technologies`, `methodology`, `related_projects`, `cta` | `PageHero` + Build scene; `ServiceExplorer` (vertical tabs ≥1024, accordion below, `#slug` deep links); "Talk to us about {service}" deep link to contact |
| Products | `/pages/products/`, `/products/` (search, category, lifecycle, pagination), `/product-categories/` | `overview`, `empty`, `cta` | Filters in URL params; `ProductCard` grid |
| Product detail | `/products/:slug/` | — | Gallery, features, verified downloads, updates, related products, "Ask about" contact deep link |
| Projects | `/pages/projects/`, `/projects/`, `/project-categories/` | `empty`, `cta` | Projects 3D scene; filters (kind, progress, category, search) |
| Project detail | `/projects/:slug/` | — | Case-study fields, gallery, technologies, links |
| About | `/pages/about/`, `/team/` | `introduction`, `story`, `mission`, `vision`, `values`, `philosophy`, `team`, `journey`, `cta` | About scene; team cards |
| Careers | `/pages/careers/`, `/careers/` | `culture`, `why`, `approach`, `openings`, `internships`, `open_application` | Job rows; general `ApplicationForm` |
| Job detail | `/careers/:slug/` | — | Bullets, `ApplicationForm fixedOpening` |
| Contact | `/pages/contact/`, `/faqs/`, `/site-settings/` | `start_project`, `general`, `collaboration`, `details`, `faq` | `InquiryForm` (reads `?topic=&type=&about=` deep links), contact details, FAQ accordion |
| Legal | `/legal/:slug/` | — | Markdown-like body |
| 404 | — | — | Noindex |

`usePageContent(key)` merges the CMS page with `FALLBACK_PAGES` so the hero renders before data arrives.

## 6. Styling system

- Tokens in `src/index.css` `@theme`: colours (`--color-ocean #1261a0`, `--color-cyan #00cfe8`, ice/mist/paper/raised, ink scale, status colours), semantic aliases (`canvas, mist, paper, raised, ink, ink-2, ink-3, muted, accent, accent-soft, highlight, focus, line, scrim`), fonts, radii (`--radius-sm 6 … xl 18px`), shadows (`--shadow-xs`, `--shadow-soft`, `--shadow-lift`), easings.
- Contrast rule documented in `ARCHITECTURE.md`: cyan never used for text; all text pairs AA.
- **The CMS shares these tokens** (one light theme for site and admin). Changing semantic tokens globally will restyle the CMS (R2-06).
- Responsive: Tailwind default breakpoints plus a rem-based `min-[68rem]` for the navbar; verified 360–1440 px in project docs.

## 7. Comparison with the design's frontend

| Aspect | Original | Design (Phase 1) | Implication |
|---|---|---|---|
| Framework | React 19, Router 7 | React 18, custom `useState` router | Port components to React 19 + Router; discard design router |
| Tailwind | v4 | v3.4 (with v4-style classes that didn't compile) | Intended design classes largely compile in v4; add `xs` breakpoint + animation utility |
| Motion | GSAP + Framer | GSAP | GSAP already available; reuse `@gsap/react` `useGSAP` |
| Data | CMS via API | Hard-coded | Bind design components to existing queries |
| Links | `<Link>` / `<a>` | `<button onClick>` | Keep real links (SEO/a11y) |
| Fonts | Manrope/Inter self-hosted | System font stack | BD-06 |
| Palette | Ocean `#1261A0` / Cyan `#00CFE8` | Blue `#0088CC` / Cyan `#00C4FF/#00D4FF` / Navy `#0B132B` | BD-06; scope new tokens to public site |
| 3D | 7 Three.js scenes | None | BD-14 (keep, drop, or reuse selectively) |
| Forms | Real (API) | Simulated | Restyle existing forms to the design |
| SEO | Server tags + resolve API | None | Keep original |
| 404 | Yes (server 404) | None | Keep original |
| Accessibility | Focus management, reduced motion, AA contrast | Several gaps (Phase 1 audit §8) | Apply original standards to ported components |

## 8. Hard-coded vs CMS-connected content (current)

| Content | Source |
|---|---|
| All page heroes and section copy | CMS (`PageContent`/`PageSection`) with fallback copy |
| Services, products, projects, jobs, FAQs, team, legal | CMS collections |
| Navigation, footer links, socials, contact details, footer texts | CMS |
| Home "Start here" route cards | **Hard-coded** (`HomePage.tsx START_ROUTES`) |
| Form option lists (project types, USD budgets, timelines, contact methods) | **Hard-coded** (`InquiryForm.tsx`) |
| Labels, empty states, button micro-copy | Hard-coded |
| "Accepting new projects" pill text | Hard-coded (toggle in CMS) |
| Default nav/footer if API fails | Hard-coded defaults |

## 9. Reusable for the redesign

| Reuse as-is | Reuse with restyle | Replace by design component |
|---|---|---|
| `lib/api.ts`, `lib/queries.ts`, `lib/types.ts` (extended), `lib/contact.ts`, `lib/hooks.ts`, `Seo`, `ScrollManager`, `Toast`, `Modal`, `Disclosure` (a11y logic), `MediaImage`, form logic (schemas, submission, honeypot, error mapping), `NotFoundPage` logic, `LegalPage`, preview banner | `Button`/`LinkButton`/`TextLink` (design pills), `Field` controls (design inputs), `Badge` (chips), `SectionHeader` (→ design SectionHeading with highlight), `CtaBand` (→ design CTA banner), `Navbar` (→ floating capsule + progress line, keep a11y), `Footer` (→ 4-column design), `EmptyState` | Home sections (hero marquee, services sticky list, products rows, work timeline, why tabs, how serpentine, testimonials deck, FAQ), Company sections, Services showcase, service detail template, products orbit/timelines, our-work arc hub, careers job board, start-a-project hero illustration |
