# Interaction Integration Mapping

All **97** Phase 1 interactions (`INTERACTION_INVENTORY.md`: I-01…I-77 and I-78a…I-78t) compared with the original website.

Columns: **Design expects** · **Original supports** (✅ yes / ◐ partly / ✗ no) · **Reuse** (existing code that can be reused) · **BE** (backend change needed) · **CMS** (CMS configuration/data needed) · **Work** (implementation).

General rules for all interactions:
- Internal navigation uses React Router `<Link>`/`NavLink` (crawlable anchors), never `<button onClick>`.
- Every auto-advancing or continuous animation gets a pause control and stops under `prefers-reduced-motion` (existing `useReducedMotion` hook).
- No global `keydown` listeners; keyboard handling scoped to focused widgets (existing `Tabs`/`AccordionItem` patterns).

---

## 1. Global (I-01 … I-25)

| ID | Element | Design expects | Original | Reuse | BE | CMS | Work |
|---|---|---|---|---|---|---|---|
| I-01 | Header logo | Home; scroll-to-top if on Home | ✅ `Logo` link | Logo | — | — | Restyle |
| I-02 | Nav links ×5 + active | Pages, active underline, parent highlight | ✅ `NavLink` active + Framer pill; `/` (not `/home`) | Navbar | — | Rename labels | Restyle; parent highlight for detail paths |
| I-03 | Nav hover | Darken | ✅ | — | — | — | Restyle |
| I-04 | Header CTA | → contact; active ring on that page | ✅ CTA from `/contact` item | Navbar | — | Label "Start a Project" | Restyle |
| I-05 | Scroll state | Solidify after 20 px | ✅ (`scrolled` > 8 px) | Navbar | — | — | Restyle capsule |
| I-06 | Scroll progress bar | Width = scroll % | ✗ | scroll hook | — | — | New (rAF/passive listener) |
| I-07 | Hamburger | Open/close | ✅ animated drawer | Navbar | — | — | Restyle |
| I-08 | Mobile menu links/CTA | Navigate & close | ✅ closes on route change | Navbar | — | — | — |
| I-09 | Mobile menu dismissal | Outside click / Esc | ✅ Esc + focus trap + scroll lock (better than design) | Navbar | — | — | Add outside-click |
| I-10 | Footer logo | Home | ✅ | Footer | — | — | — |
| I-11 | Footer company links | Pages | ✅ CMS footer group | Footer | — | Edit groups | — |
| I-12 | Footer service links ×5 | Service details | ◐ links to `/what-we-build` only | Footer | Service detail route | Add footer items to `/what-we-build/<slug>` | After WS-2 |
| I-13 | Footer product links | Product pages | ◐ data-driven if items added | Footer | — | Add items | — |
| I-14 | Footer ImageTool | ImageTool page | ✅ `/products/tavqen-imagetool` exists | — | — | Link to slug | — |
| I-15 | Footer "Inquire / Start a Project" | Contact | ✅ "Start a project" link | Footer | — | — | — |
| I-16 | Footer email | mailto | ✅ from settings | Footer | — | Verify email | — |
| I-17 | Footer socials | Company profiles | ✅ `SocialLinks` (hidden when none) | SocialIcon | — | Real URLs (BD-11) | — |
| I-18 | Privacy Policy | Privacy page | ✅ legal row (published only) | Footer | — | Publish legal page (BD-12) | — |
| I-19 | Terms | Terms page | ✅ same | Footer | — | BD-12 | — |
| I-20 | Security | Security page | ✗ no page | LegalPage | — | New legal page if wanted (BD-12) | — |
| I-21 | Inertial wheel scroll | Smoothing | ✗ (native) | — | — | — | **Recommend not porting** (BD-18) |
| I-22 | Scroll reveal | Fade-up once | ✅ `Reveal` (Framer) | Reveal | — | — | Tune offsets |
| I-23 | Back/forward | Restore route | ✅ Router | — | — | — | — |
| I-24 | Unknown URL | 404 | ✅ NotFound + HTTP 404 | NotFoundPage | — | — | Restyle |
| I-25 | Hash links `/#faq` | Scroll to section | ✅ `ScrollManager` | — | — | — | Add `id` anchors; `/#/route` not supported (by design) |

## 2. Home (I-26 … I-57)

| ID | Element | Design expects | Original | Reuse | BE | CMS | Work |
|---|---|---|---|---|---|---|---|
| I-26 | Hero "Start a Project" | → contact | ✅ hero CTA | LinkButton | — | hero_cta | Restyle |
| I-27 | Hero "Explore Our Work" | → work | ✅ secondary CTA | LinkButton | — | hero_secondary | — |
| I-28 | Hero marquee | Scroll, pause on hover | ✗ | — | Section media | Upload images | New; no fake clickability (or link to product) |
| I-29 | Hero entrance stagger | Fade-up | ✅ Reveal / SplitHeading | motion | — | — | — |
| I-30 | Services scroll-sync | Active card drives visual | ✗ | IntersectionObserver hook | — | — | New |
| I-31 | Sticky visual dashes | Scroll to service | ✗ | — | — | — | New (buttons with aria-label) |
| I-32 | Service card CTA | → detail | ◐ `/what-we-build#slug` | — | Service detail route | `cta_label` | Link to `/what-we-build/<slug>` |
| I-33 | Explore All Services | → services | ✅ | TextLink | — | section cta | — |
| I-34 | Product "View Product" | → detail | ✅ | Link | — | — | — |
| I-35 | Product row arrows | Scroll gallery | ✗ | — | — | — | New |
| I-36 | Phone card click/keyboard | → detail | ◐ cards are links | Link | — | Screenshots | Use `<a>` not role=button |
| I-37 | Phone card hover | Lift + zoom | ◐ | — | — | — | CSS |
| I-38 | Explore All Products | → products | ✅ | TextLink | — | — | — |
| I-39 | Work timeline spine scrub | GSAP scrub | ◐ GSAP scrub exists for approach timeline | `useGSAP` | — | — | Port |
| I-40 | Work cards click/keyboard | → project | ✅ links | Link | — | Featured projects | — |
| I-41 | Milestone dots | Activate on scroll | ✗ | ScrollTrigger | — | — | New |
| I-42 | Explore Our Work | → work | ✅ | — | — | — | — |
| I-43 | Why tabs | Hover/click select | ◐ `Tabs` (click/keys) | Disclosure `Tabs` | — | `why` items | Restyle; hover optional |
| I-44 | Why prev/next | Cycle | ✗ | — | — | — | New |
| I-45 | Why progress pills | Jump | ✗ | — | — | — | New |
| I-46 | Why CTAs ×2 | → contact | ✅ pattern | LinkButton | — | `why` cta | — |
| I-47 | Why panel swap animation | Animated | ✗ (Framer available) | AnimatePresence | — | — | New |
| I-48 | How serpentine draw | Scroll-scrubbed SVG | ◐ scrub pattern | useGSAP | — | `approach` items | New SVG |
| I-49 | Testimonials next/prev | Deal animation | ✗ | — | Testimonials (BD-02) | — | Blocked |
| I-50 | Testimonials click card | Reorder | ✗ | — | BD-02 | — | Blocked |
| I-51 | Testimonials swipe | Pointer | ✗ | — | BD-02 | — | Blocked |
| I-52 | Testimonials keyboard | ←/→ (global — defect) | ✗ | — | BD-02 | — | Scoped keys only |
| I-53 | FAQ accordion single-open | Q1 open | ✅ `AccordionItem` (Contact) | Disclosure | — | FAQs | Restyle |
| I-54 | FAQ category chips | Filter | ◐ API filter `?category=`; `FilterChips` | FilterChips | — | Categories (data) | Client-side filter |
| I-55 | FAQ search | Live filter | ◐ `SearchInput` | SearchInput | — | — | Client-side filter |
| I-56 | FAQ reset | Clear | ✗ | EmptyState | — | — | New |
| I-57 | FAQ "Talk to our engineers" | → contact | ✅ pattern | LinkButton | — | `faq` cta | — |

## 3. Company (I-58 … I-61)

| ID | Element | Design expects | Original | Reuse | BE | CMS | Work |
|---|---|---|---|---|---|---|---|
| I-58 | Explore Our Story | Scroll to `#story` | ✅ hash scroll (`ScrollManager`) | — | — | hero_cta_url `#story` | Add `id` |
| I-59 | Start a Project | → contact | ✅ | — | — | cta | — |
| I-60 | Card hovers | Lift/colour | ◐ `.surface` hover | — | — | — | CSS |
| I-61 | Emblem float/ring spin | Ambient (not reduced-motion safe) | ✗ | useReducedMotion | — | — | New, motion-safe |

## 4. Services & Service detail (I-62 … I-68)

| ID | Element | Design expects | Original | Reuse | BE | CMS | Work |
|---|---|---|---|---|---|---|---|
| I-62 | Showcase auto-cycle | 4.8 s, pause on hover | ✗ | — | — | Service tab fields | New + pause button + reduced motion |
| I-63 | Showcase tab click | Select | ◐ `Tabs` | Disclosure | — | — | Restyle |
| I-64 | Discuss / Explore Our Work | contact / work | ✅ hero CTAs | — | — | hero fields | — |
| I-65 | Service switcher pills | Change service | ✗ (explorer tabs on one page) | — | Detail route + `/services/` | — | Links between detail pages |
| I-66 | All Services / View All | → services | ✅ | — | — | — | — |
| I-67 | Start {X} Project / Request Technical Scope | → contact | ✅ `contactHref({topic, type})` deep link | lib/contact | — | `cta_label` (✚) | Use deep link with service type |
| I-68 | Related service cards | Change service | ✗ (related projects only) | — | ✚ related_services | Select related | New |

## 5. Products & Product detail (I-69 … I-77)

| ID | Element | Design expects | Original | Reuse | BE | CMS | Work |
|---|---|---|---|---|---|---|---|
| I-69 | Orbit nodes | Hover spotlight, click product, tooltip | ✗ | — | — | logos/accents | New (links + tooltips) |
| I-70 | Orbit category chips | Filter (dead "Creative Tools 0") | ◐ category filter via API | FilterChips | — | Categories | Hide empty categories (count from API) |
| I-71 | Spotlight View / pause | Navigate / pause | ✗ | — | — | — | New |
| I-72 | Explore Products ↓ | Scroll to gallery | ✅ hash scroll | — | — | cta `#products` | — |
| I-73 | ImageTool "View Product" | ImageTool page | ✅ slug exists | — | — | Product content (BD-07) | — |
| I-74 | Why/How timelines auto-advance | 2.6/2.4 s, hover pause | ✗ | — | — | sections | New + pause + reduced motion |
| I-75 | Meet TAVQEN | → company | ✅ link | — | — | section cta | — |
| I-76 | Gallery thumbnails/arrows | Swap image | ✅ `Gallery` component | Gallery | — | Screenshots | Restyle to thumbnail strip |
| I-77 | More products card | Open product (design defect: stale) | ✅ router params refetch — defect absent | — | — | related | — |

## 6. Our Work, Careers, Start a Project (I-78a … I-78t)

| ID | Element | Design expects | Original | Reuse | BE | CMS | Work |
|---|---|---|---|---|---|---|---|
| I-78a | Our Work filter tabs + sliding pill | Filter cards | ◐ category filter (API, URL params) | FilterChips, Framer layout | — | Categories | Restyle (pill via Framer `layoutId`) |
| I-78b | Arc nodes/labels/arrows/mobile pills | Scroll to card | ✗ | — | — | `short_title` (✚) | New |
| I-78c | Scroll-synced active card | Highlight | ✗ | IO hook | — | — | New |
| I-78d | Our Work ←/→ (global) | Step projects | ✗ | — | — | — | Scoped to hub only |
| I-78e | Project card / View Project | → detail | ✅ links | ProjectCard | — | — | Restyle |
| I-78f | Mobile "+1 More" toggle | Expand | ✗ | — | — | — | New |
| I-78g | Start a project capsule | → contact | ✅ | — | — | cta | — |
| I-78h | Back to Our Work / Explore All | → work | ✅ breadcrumbs | Breadcrumbs | — | — | — |
| I-78i | Careers department tabs | Filter roles | ◐ API filter `department` exists | — | — | Department values | Client-side tabs |
| I-78j | Role select | Show details | ◐ job rows → detail pages | JobRow | ✚ job fields | — | Inspector + link to `/careers/<slug>` |
| I-78k | Apply for this Role | Show form | ✅ `ApplicationForm fixedOpening` | ApplicationForm | — | — | Embed in inspector |
| I-78l | Careers validation | Required name/email | ✅ zod + server | — | — | — | — |
| I-78m | Careers submit | **Send application** (design simulates) | ✅ **real** `POST /applications/`, stored, e-mailed | ApplicationForm | Only if BD-10 relaxes résumé | careers_email | Restyle; add résumé + consent |
| I-78n | Pitch Yourself | General application (design defect: role-specific) | ✅ general application (no opening) | ApplicationForm | — | `open_application` | — |
| I-78o | Start Project Brief / Book 15-Min Call | Scroll to form / call card (no booking) | ◐ hash scroll | — | Booking only if BD-17 | `call` section | Scroll anchors; booking out of scope unless decided |
| I-78p | Service toggle chips | Multi-select (2 preselected — defect) | ◐ single `project_type` select | InquiryForm | BD-09 | Service records as options | No preselection |
| I-78q | Budget select | Choose (preselected — defect) | ◐ USD budget select | InquiryForm | — | INR options (BD-09) | No preselection |
| I-78r | Inquiry submit | **Send inquiry** (design simulates) | ✅ **real** `POST /inquiries/` → DB + CRM lead + e-mail | InquiryForm | BD-09 only | — | Restyle; map fields |
| I-78s | Send another message | Reset (design keeps values — defect) | ✅ `reset()` on new message | InquiryForm | — | — | — |
| I-78t | tel / wa.me / mailto | Call / chat / email | ◐ tel + mailto from settings; no WhatsApp | Footer/Contact | ✚ `whatsapp_number` | Enter number | `https://wa.me/<digits>` built from setting |

## 7. Summary

| Category | Count |
|---|---|
| Already supported by the original (✅) | 50 (Global 20, Home 11, Company 2, Services 3, Products 5, I-78 group 9) |
| Partly supported — reuse + restyle/extend (◐) | 20 (Global 2, Home 8, Company 1, Services 1, Products 1, I-78 group 7) |
| Not supported today (✗) — mostly new frontend behaviour | 27 (Global 3, Home 13, Company 1, Services 3, Products 3, I-78 group 4) |
| **Total** | **97** |
| …of which depend on a business decision | 7: I-20 (security page, BD-12), I-21 (inertial scroll, BD-18), I-49–I-52 (testimonials, BD-02), I-78o (booking, BD-17) |

Backend changes are needed for only: service detail route & related services (I-12, I-32, I-65, I-68), WhatsApp setting (I-78t), inquiry services/AI choice (I-78p, BD-09), optional résumé relaxation (I-78m, BD-10), testimonials (BD-02). **Both design forms that simulate success are already backed by real, working endpoints in the original** — the work is to restyle the existing forms, not to build submission workflows. No new e-mail destination or notification system is introduced.
