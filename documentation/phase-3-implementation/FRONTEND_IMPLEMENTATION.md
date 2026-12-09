# Frontend Implementation

Stack is unchanged: React 19, React Router 7, Tailwind CSS v4, TanStack Query. **No new
dependencies.**

## Structure

| Path | Purpose |
|---|---|
| `src/components/site/primitives.tsx` | Design-system primitives: `ButtonLink`, `ArrowLink`, `ExploreLink`, `Eyebrow`, `Highlight`, `SectionHeading`, `Chip`, `StatusPill`, `StatStrip`, `CtaBanner`, `IconTile`, `Paragraphs`, `SmartLink` (internal/external), `nn()` |
| `src/components/site/ServiceVisual.tsx` | Decorative service illustrations (mobile / web / ai / software / game). Neutral labels only, no claims. |
| `src/components/site/hooks.ts` | `useScrollProgress`, `useAutoAdvance` (pauses when hidden, on hover/pause, under reduced motion) |
| `src/components/sections/home.tsx` | Home hero + marquee, product rows, work timeline, "Why" principles (ARIA tabs), scroll-drawn process serpentine, FAQ explorer |
| `src/components/sections/ServicesSticky.tsx` | Services list with sticky illustration (home and services) |
| `src/components/sections/services.tsx` | Services showcase hero (auto-cycling tabs + pause), founder reasons |
| `src/components/sections/products.tsx` | Products orbit hero, editorial principles timeline, lifecycle strip |
| `src/components/layout/Navbar.tsx` / `Footer.tsx` | Floating capsule navbar with scroll-progress bar and mobile menu (focus trap, Escape / outside click); 5-column CMS-driven footer |
| `src/pages/public/*` | One file per route (see table below) |

## Pages

| Route | Page | Design source | Notes |
|---|---|---|---|
| `/` | `HomePage` | Home | Hero, marquee (genuine showcase gallery from the CMS), 2 services, 2 featured products, work timeline, why, process, FAQ |
| `/about` | `AboutPage` | Company | Hero, story, vision & mission, values, philosophy, team, journey, capabilities, future, CTA. Existing sections without a design slot (philosophy, team, journey) are kept and restyled. |
| `/what-we-build` | `WhatWeBuildPage` | Services | Showcase hero, all services (sticky illustration), founder reasons, CTA. Old `#slug` deep links still scroll to the card. |
| `/what-we-build/:slug` | `ServiceDetailPage` (**new**) | Service (website/mobile/…) | Switcher, hero card, challenge vs approach, deliverables, process + stack, related services. Every block is omitted when its CMS field is empty. |
| `/products` | `ProductsPage` | Products | Orbit hero, product rows **with the original search / status / category filters and pagination**, principles timeline, lifecycle, CTA |
| `/products/:slug` | `ProductDetailPage` | Product (pdf/player/imagetool) | Hero card with phone preview + thumbnails, key facts, downloads (verified only), platforms, about, features with benefit, full gallery (lightbox), updates, related |
| `/projects` | `ProjectsPage` | Our Work | Arc hub spotlight (desktop) / chip selector (mobile; no overlap), filter dock with original filters + pagination, cards, next-step CTA |
| `/projects/:slug` | `ProjectDetailPage` | Work (finora/…) | Hero card with impact + stats + links, narrative, case study, sidebar, gallery, related, CTA. The summary is shown once; the description renders only if it differs. |
| `/careers` | `CareersPage` | Careers | Hero, perks, department tabs + role board + inspector (links to `/careers/<slug>`), culture/approach, quick apply ("Pitch yourself") |
| `/careers/:slug` | `JobDetailPage` | — (restyle) | Role card, description, bullet lists, application form fixed to the opening |
| `/contact` | `ContactPage` | Start a Project | Hero with topic cards, inquiry form, direct channels (email / phone / WhatsApp / address / office hours), next steps, call card, FAQ |
| `/legal/:slug`, `*` | `LegalPage`, `NotFoundPage` | Unknown route | Restyled |

Unchanged routes: `/admin/*`, client portal, `/p/<token>` proposals and all API routes.

## Design tokens and fidelity

- `index.css` adds `--font-tq`, `tq-*` colours, `.tq-site` scope (resets the CMS base heading
  font), and utilities `tq-gradient-text`, `tq-gradient-bg`, `tq-accent-bg`, `tq-dot-grid(-soft)`,
  `tq-line-grid`, `mask-radial-edges`, `no-scrollbar`, plus the marquee, orbit, float and fade
  keyframes, all disabled under `prefers-reduced-motion`.
- The original `@theme` overrides `--radius-*` and `--shadow-xs`, so design radii and shadows use
  explicit values (`rounded-[12px]`, `shadow-[…]`).
- Tailwind v4 compiles some classes that the design's v3 build silently ignored (`xs:`, half-step
  spacing, `animate-in`). Those families were removed so the result matches what the design
  actually **rendered**, as approved.
- `.tq-form` re-points the existing accessible `Field` components' tokens to the redesign palette,
  so the form logic and ARIA wiring are reused rather than duplicated.

## Accessibility decisions (WCAG 2.2 AA)

| Use | Design value | Shipped | Ratio on white |
|---|---|---|---|
| Captions / muted text | `#94A3B8` | `#64748B` | 4.76:1 |
| Small blue text / links | `#0088CC` | `#0072B1` | 5.2:1 |
| Gradient headline (`tq-gradient-text`) | `#00D4FF→#0088CC` | **reference value restored** (fidelity pass) | cyan stop < 3:1 |
| Button gradient (`tq-gradient-bg`), white text | `#00D4FF→#0088CC` | **reference value restored** (fidelity pass) | cyan end ≈ 1.8:1 |
| Home hero subtitle | `#64748B` | **reference value restored** | ≈ 4.0:1 on `#EAE8E4` |

Fidelity pass (Dec 2026): gradients, buttons and the hero subtitle were returned to the exact
reference values at the owner's request; the remaining small-text shades (`#007DBC`, `#64748B`
captions) stay AA-safe. Pause controls for auto-rotating content are visually hidden until they
receive keyboard focus.
| Input / chip boundaries | `#E2E8F0` | `#7C8BA0` | 3.5:1 (1.4.11) |

Decorative-only accents keep the bright reference gradient (`tq-accent-bg`).

Other measures:

- Every auto-advancing element (marquee, services tabs, products orbit, timelines) pauses on
  hover, has an explicit pause button where it runs continuously, and stops under reduced motion.
- Tabs use the ARIA tabs pattern with arrow-key navigation. The process serpentine has a
  card-based alternative on mobile.
- `StatStrip` was fixed so the label is a real `<dt>`; previously it was announced twice.
- The mobile menu traps focus and closes on Escape and on outside click.
- External links announce "opens in a new tab".

## Font

Selawik (Microsoft, OFL 1.1, Reserved Font Name "Selawik") is bundled as woff2 in
`src/assets/fonts/selawik/` with `OFL.txt` and a provenance `README.md` (release archive
SHA-256). The stack is `'Segoe UI', 'Selawik', …`: Windows uses Segoe UI as in the design, and
other platforms get the metric-compatible Selawik. The CMS admin keeps its original fonts.
