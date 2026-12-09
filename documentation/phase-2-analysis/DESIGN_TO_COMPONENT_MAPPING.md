# Design-to-Component Mapping

Compares the Phase 1 design's **16 component modules (C-01…C-16)**, **9 page modules (PG-1…PG-9)**, **15 inline sub-components** and **24 recurring UI patterns (U-01…U-24)** with the original frontend (`website/src/components/*`, `website/src/pages/public/*`).

Principle: implement the design **in the original architecture** (React 19, Router links, TanStack Query data, existing a11y/motion helpers, Tailwind v4 tokens). Do **not** copy the design repo's files, router, hard-coded data or fake form handlers.

Classification: **REUSE AS-IS** · **MODIFY EXISTING** (restyle/extend an existing component) · **CREATE NEW COMPONENT** · **AVOID DUPLICATE** (consolidate several design copies into one).

Proposed home for new public components: `website/src/components/site/` (design-system partials) and `website/src/components/sections/` (page sections), keeping `components/ui` for shared primitives used by the CMS too.

---

## 1. Code components (C-01 … C-16)

| ID | Design component | Existing counterpart | Classification | Integration notes |
|---|---|---|---|---|
| C-01 | `Navbar` (floating capsule, scroll-progress line, active underline, CTA, mobile dropdown) | `components/layout/Navbar.tsx` (full-width bar, hide-on-scroll, drawer with focus trap, CMS links, `min-[68rem]` breakpoint) | MODIFY EXISTING | Keep data (`useNavigation`), `NavLink` active logic, focus trap/Escape/scroll lock, rem breakpoint; restyle to capsule; add progress line; CTA from `/contact` nav item; parent highlighting for detail routes via `NavLink` prefix matching |
| C-02 | `Footer` (4 columns, status pill, socials, contact, legal bar) | `components/layout/Footer.tsx` | MODIFY EXISTING | Keep CMS groups, published-legal filter, `SocialLinks`; add link badges (GAP-09), status text (GAP-01) |
| C-03 | `SectionHeading` (eyebrow pill + title + gradient highlight + suffix + description, align, level) | `components/content/blocks.tsx: SectionHeader` (eyebrow/title/body/action, align) | MODIFY EXISTING (or new `SectionHeading` replacing it on public pages) | Add `highlight`, `suffix`, heading level, eyebrow icon; line-height ≥1.15 (Phase 1 §2.4 fix); fed by `PageSection.eyebrow/title/highlight/body` |
| C-04 | `Hero` (home headline, 2 CTAs, image marquee) | Home hero in `HomePage.tsx` (3D scene + "start here") | CREATE NEW COMPONENT | Data: `PageContent(home)` hero fields + `hero_showcase` section media (GAP-12); marquee CSS keyframes; non-clickable cards should not look clickable (Phase 1 I-28) or link to products |
| C-05 | `WhatWeBuild` / `ServicesSection` (sticky visual + scroll-synced list, `limit`, `isFullPage`) | `ServiceList` (Home), `ServiceExplorer` (What We Build) | CREATE NEW COMPONENT (replaces both) | One component with `limit` prop; data `Service[]` (order, features, cta label, visual type); links to service detail |
| C-06 | `OurProducts` / `ProductsSection` (product rows + phone galleries, `limit`) | `ProductCard` grid, Home `WorkRow` list | CREATE NEW COMPONENT | Data: products + `screenshots` (use **real screenshots**, not phone placeholder images); arrows use real buttons; cards link to `/products/<slug>` |
| C-07 | `RecentWork` (home timeline, scrubbed spine) | Home `WorkColumn` projects | CREATE NEW COMPONENT | Data: featured projects (`is_featured`); counters computed; GSAP ScrollTrigger via `useGSAP` |
| C-08 | `WhyTavqen` (6 principles, tabs + detail card) | — | CREATE NEW COMPONENT | Data: home section `why` items `{title, description, tag, icon, points[]}` (GAP-03); use existing `Tabs` ARIA pattern |
| C-09 | `HowTavqen` (serpentine SVG process / mobile cards) | Home `Approach` (GSAP vertical timeline) | CREATE NEW COMPONENT (reuse `approach` section data) | Data: existing home `approach` items + `tagline`, `icon` keys |
| C-10 | `Testimonials` (fanned card deck) | — | CREATE NEW COMPONENT — **blocked by BD-02** | Only with genuine testimonials (GAP-05); remove global arrow-key capture (Phase 1 I-52) |
| C-11 | `FAQ` (search + category chips + accordion + CTA card) | Contact page FAQ uses `AccordionItem` | MODIFY EXISTING / NEW wrapper | Reuse `useFaqs`, `AccordionItem`, `SearchInput`, `FilterChips`; categories derived from data; CTA card from section fields |
| C-12 | `DevelloServicesShowcase` (auto-cycling tabbed window) | — | CREATE NEW COMPONENT | Data: services (`short_title`, `tagline`, `badge`, `visual_type`); pause control + reduced-motion stop (Phase 1 U5) |
| C-13 | `WhyFoundersServices` (4 reason cards) | — | CREATE NEW COMPONENT | Data: what-we-build section `reasons` items + icon |
| C-14 | `ServiceVisuals` (8 animated mock-ups + selector) | — | CREATE NEW COMPONENT — **AVOID DUPLICATE** | Single module used by C-05, C-12 and service detail (design has 3 copies). Selected by `Service.visual_type` enum (not substring match on id). Remove unverified badges ("SOC-2", "99.99%") unless BD-16 approves |
| C-15 | `TavqenProductsOrbit` | Products `PageHero` + 3D Products scene | CREATE NEW COMPONENT | Data: products + categories with counts (API); orbit pause control; respects reduced motion |
| C-16 | `Careers` (perks + department filter + role board + inspector + quick apply) | `CareersPage` + `JobRow` + `ApplicationForm` | MODIFY EXISTING / NEW board | Data: careers sections + `/careers/`; departments derived from `department`; quick-apply wraps **existing `ApplicationForm` logic** with design styling (+résumé, consent) |

## 2. Page modules (PG-1 … PG-9)

| ID | Design page module | Existing module | Classification |
|---|---|---|---|
| PG-1 | `Home.tsx` | `pages/public/HomePage.tsx` | MODIFY EXISTING (recompose with new sections) |
| PG-2 | `CompanyPage.tsx` | `AboutPage.tsx` | MODIFY EXISTING |
| PG-3 | `ServicesPage.tsx` | `WhatWeBuildPage.tsx` | MODIFY EXISTING |
| PG-4 | `ServiceDetailPage.tsx` | — | CREATE NEW (`pages/public/ServiceDetailPage.tsx`, route `what-we-build/:slug`) |
| PG-5 | `ProductsPage.tsx` | `ProductsPage.tsx` | MODIFY EXISTING (keep URL-param filters if useful) |
| PG-6 | `ProductDetailPage.tsx` | `ProductDetailPage.tsx` | MODIFY EXISTING |
| PG-7 | `OurWorkPage.tsx` | `ProjectsPage.tsx` | MODIFY EXISTING |
| PG-8 | `WorkDetailPage.tsx` | `ProjectDetailPage.tsx` | MODIFY EXISTING |
| PG-9 | `StartAProjectPage.tsx` | `ContactPage.tsx` | MODIFY EXISTING |
| — | (none) | `JobDetailPage`, `LegalPage`, `NotFoundPage`, `ProposalViewPage` | Restyle `JobDetailPage`/`LegalPage`/`NotFoundPage` to the design language; leave `ProposalViewPage` untouched |

## 3. Inline sub-components

| Design | Classification | Note |
|---|---|---|
| 5 service mock-ups in `WhatWeBuild.tsx` | AVOID DUPLICATE → C-14 | |
| 5 tab canvases in `DevelloServicesShowcase.tsx` | AVOID DUPLICATE → C-14 | AI n8n flow becomes one visual variant |
| `ClientAvatar` (initials fallback) | CREATE NEW (inside testimonials) | Only if BD-02 |
| `EditorialTimeline` (Products why) | CREATE NEW (`components/sections/EditorialTimeline.tsx`) | Reusable for any 4-step numbered timeline |
| Lifecycle strip (Products how) | CREATE NEW | Data: products section items |
| Arc hub, filter dock, mobile selector (Our Work) | CREATE NEW | Fix mobile selector overlap (Phase 1 R2) |
| Start-a-Project portal illustration | CREATE NEW (decorative SVG, `aria-hidden`) | Remove "NDA Protected" label unless BD-16 |
| Company emblem card | CREATE NEW | Use existing brand assets (`public/brand/`, `Logo`) |

## 4. Recurring UI patterns (U-01 … U-24)

| ID | Pattern | Existing | Classification | Target |
|---|---|---|---|---|
| U-01 | Eyebrow pill | `.eyebrow` text class | MODIFY EXISTING | `site/Eyebrow` (pill, icon optional) |
| U-02 | Section heading | `SectionHeader` | MODIFY EXISTING | `site/SectionHeading` (C-03) |
| U-03 | Primary gradient button | `Button`/`LinkButton` `primary` | MODIFY EXISTING | add `variant="gradient"` (site only) — keep CMS buttons unchanged |
| U-04 | Secondary button | `Button` `secondary` | MODIFY EXISTING | add pill variant |
| U-05 | Dark pill button | — | CREATE NEW (variant) | `variant="dark"` |
| U-06 | Text-link CTA | `TextLink` | REUSE (restyle) | |
| U-07 | Outline "Explore all" pill + caption | — | CREATE NEW | `site/ExploreLink` |
| U-08 | Card (hover cyan glow, lift, selected bar) | `.surface` | MODIFY EXISTING | `site/Card` |
| U-09 | Icon tile | ad-hoc spans | CREATE NEW | `site/IconTile`; icons via existing `Icon` (extend icon set with needed glyphs) |
| U-10 | Chip / tag | `Badge`, `TagList` | MODIFY EXISTING | variants: tech, category, status, count, mono |
| U-11 | Status pill with pulsing dot | Footer "Accepting new projects" pill | MODIFY EXISTING | `site/StatusPill` (reduced-motion: no pulse) |
| U-12 | CTA banner | `CtaBand` | MODIFY EXISTING | add secondary button + note |
| U-13 | Full-bleed CTA band (Our Work) | — | CREATE NEW | |
| U-14 | Dark CTA card (FAQ) | — | CREATE NEW | |
| U-15 | Window frame mock-up | — | CREATE NEW | part of C-14 |
| U-16 | Phone mock-up card | — | CREATE NEW | uses real product screenshots |
| U-17 | Circular icon button | ad-hoc | CREATE NEW | `site/IconButton` with `aria-label` |
| U-18 | Segmented filter with sliding pill | `FilterChips`, `SegmentedField` (forms) | MODIFY EXISTING | `site/SegmentedFilter` (Framer `layoutId` pill instead of GSAP is acceptable) |
| U-19 | Progress pills/dots | — | CREATE NEW | |
| U-20 | Watermark number | — | CREATE NEW (CSS) | |
| U-21 | Decorative backgrounds (glow, dot grid, line grid, beam, brackets) | `.grid-lines`, `.hero-glow` | MODIFY EXISTING | add utilities in `index.css` |
| U-22 | Form controls | `Field` components | MODIFY EXISTING | add site variant (rounded-xl, slate bg, cyan focus ring) — labels already associated (fixes Phase 1 a11y gap) |
| U-23 | Success state panel | Inquiry/Application success states | MODIFY EXISTING | show server reference number |
| U-24 | Stats / metric strip | — | CREATE NEW | `site/StatStrip` fed by `metrics`/`stats` JSON |

## 5. Components to keep untouched

`components/ui/Modal`, `Toast`, `Disclosure` (logic), `Navigation` (Breadcrumbs/Pagination/Search), `States`, `components/proposal/*`, all of `admin/*` and `client/*` (except CMS editor enhancements in WS-4), `components/three/*` (until BD-14), `lib/api.ts`, `lib/queries.ts` (extend only), `Seo.tsx`.

## 6. Duplicates to avoid

| Risk | Rule |
|---|---|
| Three copies of service mock-ups | One `ServiceVisuals` module |
| Five copies of services list / two of products | One CMS collection each; components read the API |
| A second button/field system for the public site | Variants on existing `Button`/`Field`, scoped tokens |
| A second SEO head component | Keep `Seo.tsx` |
| A second router or data layer | Keep React Router + TanStack Query |
| A second contact/applications endpoint | Keep `/inquiries/`, `/applications/` |
