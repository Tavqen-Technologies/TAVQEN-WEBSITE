# Design-to-Page Mapping

Maps every design URL (Phase 1 `PAGE_INVENTORY.md`: 18 canonical URLs + aliases/edge cases) and every original route. URL recommendations follow **BD-01**:

- **Option A (recommended, preserves existing URLs):** keep the original canonical paths; rename only navigation labels in the CMS; add the one genuinely new route family (service detail) under the existing services path: `/what-we-build/<slug>`; add CMS redirect rules for design-era aliases.
- **Option B (adopt design names):** canonical paths become `/company`, `/services`, `/services/<slug>`, `/our-work`, `/start-a-project`; 301 redirects from `/about`, `/what-we-build`, `/projects`, `/contact`. Project detail stays `/projects/<slug>` in both options (design already uses it). Requires engine, router, CMS editor, fallback, seed and test changes.

Never use the design's query-string URLs (`/service?id=`, `/product?id=`) as canonicals.

---

## 1. The 18 design URLs

| # | Design page | Design URL | Existing page | Existing URL | Target URL (Option A) | Target URL (Option B) | Existing frontend | CMS connection | SEO connection | Required changes |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Home | `/` | Home | `/` | `/` | `/` | `pages/public/HomePage.tsx` | `PageContent(home)` + 10 sections + featured products/projects + services | Page entry `/`, Organization + WebSite schema | Full visual rebuild; new sections (hero showcase, why, how, testimonials*, FAQ); CMS fields (highlight, items keys, section media) |
| 2 | Company | `/company` | About | `/about` | `/about` (nav label "Company") | `/company` (301 from `/about`) | `AboutPage.tsx` | `PageContent(about)` sections introduction/story/mission/vision/values/philosophy/team/journey/cta | `AboutPage` schema | Rebuild; new sections (what we build tiles, looking ahead); founded year/location (BD-05) |
| 3 | Services | `/services` | What We Build | `/what-we-build` | `/what-we-build` (nav label "Services") | `/services` (301 from `/what-we-build`) | `WhatWeBuildPage.tsx` | `PageContent(what-we-build)` + `/services/` | Page entry | Rebuild: showcase hero, services sticky list, why-founders, CTA |
| 4 | Service detail — Mobile | `/service?id=mobile-app-development` | — (explorer tab `#mobile-application-development`) | `/what-we-build#mobile-application-development` | `/what-we-build/<slug>` | `/services/<slug>` | none | `Service` record (exists) | **None — must add** | **New route + template**, Service fields, SEO engine kind |
| 5 | Service detail — Website | `/service?id=website-development` | — (`#web-development`) | — | `/what-we-build/<slug>` | `/services/<slug>` | none | `Service` | must add | as #4 |
| 6 | Service detail — AI | `/service?id=ai-solutions` | — (**no AI service exists**) | — | `/what-we-build/<slug>` (if BD-03 adds AI) | `/services/<slug>` | none | new `Service` record + `ai` icon | must add | as #4 + content |
| 7 | Service detail — Custom | `/service?id=custom-software` | — (`#custom-software-development`) | — | `/what-we-build/<slug>` | `/services/<slug>` | none | `Service` | must add | as #4 |
| 8 | Service detail — Game | `/service?id=game-development` | — (`#game-development`) | — | `/what-we-build/<slug>` | `/services/<slug>` | none | `Service` | must add | as #4 |
| 9 | Products | `/products` | Products | `/products` | `/products` (nav label per BD-07, "SaaS Products" in design) | same | `ProductsPage.tsx` | `PageContent(products)` + `/products/` + categories | CollectionPage | Rebuild: orbit hero, product rows, why timeline, how-we-build, CTA |
| 10 | Product — PDF | `/product?id=pdf` | Product detail | `/products/tavqen-pdf` | `/products/tavqen-pdf` | same | `ProductDetailPage.tsx` | `Product` (published, available, 1 screenshot locally) | SoftwareApplication + Breadcrumb | Rebuild template; `stats`; feature `benefit` |
| 11 | Product — VPlayer | `/product?id=player` | Product detail | `/products/tavqen-vplayer` | `/products/tavqen-vplayer` | same | same | `Product` (published, in development, empty) | same | Content (BD-07) |
| 12 | Our Work | `/our-work` | Projects | `/projects` | `/projects` (nav label "Our Work") | `/our-work` (301 from `/projects`) | `ProjectsPage.tsx` | `PageContent(projects)` + `/projects/` + categories | CollectionPage | Rebuild: hero, filter dock, arc hub, cards, next-step CTA |
| 13 | Project — GramSetu | `/projects/gramsetu` | Project detail | `/projects/<slug>` | `/projects/<slug>` | same | `ProjectDetailPage.tsx` | `Project` (record does not exist) | WebPage + Breadcrumb | Template rebuild; content only if BD-08 verifies |
| 14 | Project — Finora | `/projects/finora` | Project detail | — | same | same | same | (no record) | same | as #13 |
| 15 | Project — MediCare | `/projects/medicare` | Project detail | — | same | same | same | (no record) | same | as #13 |
| 16 | Project — Shopora | `/projects/shopora` | Project detail | — | same | same | same | (no record) | same | as #13 |
| 17 | Careers | `/careers` | Careers | `/careers` | `/careers` | same | `CareersPage.tsx` | `PageContent(careers)` + `/careers/` | CollectionPage | Rebuild: perks, department filter, role board/inspector, quick-apply (real API) |
| 18 | Start a Project | `/start-a-project` | Contact | `/contact` | `/contact` (nav CTA label "Start a Project") | `/start-a-project` (301 from `/contact`) | `ContactPage.tsx` | `PageContent(contact)` + `/faqs/` + settings | ContactPage | Rebuild: hero illustration, inquiry form (existing API), direct channels, call card |

## 2. Design aliases and edge cases (Phase 1 §3)

| Design URL | Design behaviour | Target behaviour (Option A) | Mechanism |
|---|---|---|---|
| `/home` | Home | 301 → `/` | RedirectRule (data) |
| `/about` | Company | canonical page | — |
| `/company` | Company | 301 → `/about` | RedirectRule |
| `/services` | Services | 301 → `/what-we-build` | RedirectRule |
| `/service` (no id / any id) | Mobile App Development | 301 → `/what-we-build` (query ignored by middleware) | RedirectRule |
| `/service/<id>` | Mobile App Development | 301 per slug if the design ids differ from final slugs (e.g. `/service/ai-solutions` → `/what-we-build/<ai-slug>`) — optional | RedirectRule per path |
| `/product`, `/product?id=…` | PDF | 301 → `/products` | RedirectRule |
| `/product?id=imagetool` | PDF (defect) | `/products/tavqen-imagetool` exists as a real (in-development) record | Link directly to the slug |
| `/work`, `/our-work` | Our Work | 301 → `/projects` | RedirectRule |
| `/projects/unknown` | GramSetu (defect) | 404 page with HTTP 404 | Existing |
| `/career` | Careers | 301 → `/careers` | RedirectRule |
| `/contact`, `/project` | Start a Project | `/contact` canonical; `/project` 301 → `/contact` | RedirectRule |
| `/start-a-project` | Start a Project | 301 → `/contact` | RedirectRule |
| `/services/` (trailing slash) | Services | Normalised by engine/middleware | Existing |
| `/#/services` (hash route) | Services | Not supported (hash routes are client-only; never indexed) | — |
| `/#faq` | Home scrolled to FAQ | Supported by `ScrollManager` if the FAQ section has `id="faq"` | Frontend |
| unknown path | Home (no 404) | `NotFoundPage` + HTTP 404 | Existing |

Under Option B the redirect directions reverse for `/about`, `/what-we-build`, `/projects`, `/contact`.

## 3. Original routes not present in the design (must not be removed silently)

| Original route | Purpose | Design equivalent | Recommendation |
|---|---|---|---|
| `/products/tavqen-imagetool`, `/products/tavqen-vpn` | Product records (published, in development) | ImageTool appears in design gallery/footer as "In Dev"; **VPN does not appear** | Keep routes; VPN visibility is BD-07 |
| `/careers/<slug>` | Job detail page (+ JobPosting schema) | Design shows role details in an inspector panel on `/careers` | **Keep** detail pages for SEO (JobPosting) and deep links; inspector links to them (or both) |
| `/legal/privacy-policy`, `/legal/terms-of-use` | Legal pages (drafts) | Footer links mis-routed in design | Keep; link footer legal items once published (BD-12) |
| `/admin/*` | CMS | — | Untouched |
| `/client/*` | Client portal | — | Untouched (noindex) |
| `/proposal/:token` | Private proposal | — | Untouched (noindex) |
| `/robots.txt`, `/sitemap.xml` | SEO | — | Untouched |
| `/api/*`, `/django-admin/`, `/api/docs/` | System | — | Untouched |
| 404 (`*`) | Not-found page | none in design | Restyle in design language; keep HTTP 404 |
| Home "Where would you like to start?" grid, Home intro/studio/product-company, About team/philosophy/journey, Contact general/collaboration explanations, What We Build technologies/methodology/related projects, Careers culture/approach/internships | Existing content sections | Not in the design | BD-19: drop from layout (keep data, set `is_visible=false`) or keep as extra blocks |

## 4. Page-level summary

| Design page | Integration verdict |
|---|---|
| Home | MODIFY EXISTING page record; mostly new components; CMS extension |
| Company | MODIFY EXISTING (About) |
| Services | MODIFY EXISTING (What We Build) |
| Service detail ×5 | CREATE NEW route/template; EXTEND `Service`; EXTEND SEO engine |
| Products | MODIFY EXISTING |
| Product detail ×2 | MODIFY EXISTING template; minor model extension |
| Our Work | MODIFY EXISTING (Projects) |
| Project detail ×4 | MODIFY EXISTING template; records NEED BUSINESS DECISION |
| Careers | MODIFY EXISTING; minor model extension; form adjustments |
| Start a Project | MODIFY EXISTING (Contact); form field decisions |
