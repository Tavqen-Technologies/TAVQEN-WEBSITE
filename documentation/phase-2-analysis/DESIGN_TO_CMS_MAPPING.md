# Design-to-CMS Mapping (Section Mapping)

Every section of every design page (Phase 1 `PAGE_BY_PAGE_ANALYSIS.md`, `CMS_INTEGRATION_REQUIREMENTS.md`) mapped to the original system.

Columns: **Design section** · **Existing section / component** · **Existing CMS source** · **Required CMS fields (✚ = new)** · **API data** · **Media** · **SEO** · **Approach** · **Class.**

Classes: **REUSE AS-IS** · **MODIFY EXISTING** · **EXTEND EXISTING** · **CREATE NEW COMPONENT** · **REQUIRES CMS EXTENSION** · **NEEDS BUSINESS DECISION** (a section can carry more than one).

Section keys marked ✚ are new `PageSection` keys to be created by extending `seed_site` (create-if-missing; never overwrites). Items shapes use the existing `items` JSON; keys beyond `title/description` require the CMS items editor enhancement (GAP-03) but **no migration**.

Static template labels (e.g. "Scope & Deliverables", "Execution Cadence") stay in the frontend, per the "CMS manages content, not layout" principle.

---

## 0. Global chrome

| Design section | Existing | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Navbar links (Home, Company, Services, SaaS Products, Our Work) | `Navbar` | `NavigationItem(header)` | label, url, order (exist) | `/navigation/` | — | Crawlable `<a>` links | Edit labels in CMS; restyle component | MODIFY EXISTING |
| Navbar CTA "Start a Project" | Navbar CTA from `/contact` item | `NavigationItem` label | existing | `/navigation/` | — | — | Rename `/contact` item label to "Start a Project" | REUSE AS-IS (data) |
| Logo | `Logo` (TQ geometry) | `site_name` | existing | `/site-settings/` | `public/brand/*` | Organization logo | Reuse official brand assets | REUSE AS-IS / BD-06 |
| Footer brand description | Footer | `SiteSettings.footer_text` | existing | settings | — | — | — | REUSE AS-IS |
| Footer status pill ("Available for Q1 & Q2 Projects") | Footer pill (hard-coded "Accepting new projects") | `accepting_projects` (bool) | ✚ `availability_text` | settings | — | — | Text from settings, shown when flag on | REQUIRES CMS EXTENSION · BD-15 |
| Footer columns + links | Footer groups | `NavigationItem(footer, group)` | existing; ✚ `badge` ("Hiring", "App", "In Dev") | `/navigation/` | — | Internal links | Add badge field or drop badges | EXTEND EXISTING · BD-15 |
| Footer socials | `SocialLinks` | `SiteSettings.social_links` | existing | settings | — | Organization `sameAs` | Real URLs needed | REUSE AS-IS · BD-11 |
| Footer contact (email, location) | Footer contact column | `contact_email`, `address` | existing | settings | — | — | — | REUSE AS-IS |
| Legal bar "© year TAVQEN Technologies Private Limited" + Privacy/Terms/Security | Footer legal row | `site_name`, `footer_note`, `NavigationItem(legal)` + published `LegalPage` | ✚ legal name (or `SEOGlobalSettings.organization_legal_name`) | settings, `/legal/` | — | — | Show only published legal pages (existing rule) | EXTEND EXISTING · BD-06 · BD-12 |

## 1. Home (`/`) — `PageContent(home)`

| Design section | Existing section / component | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Hero (2-line H1, subtitle, 2 CTAs) | Hero (3D) | `hero_title`, `hero_subtitle`, `hero_cta_*`, `hero_secondary_*` | existing (forced line break: allow `\n` in title) | `/pages/home/` | — | H1 = `hero_title`; description fallback | New hero component bound to existing fields | MODIFY EXISTING |
| Hero marquee (4 showcase images) | — | — | ✚ section `hero_showcase` with ordered media list (title/alt via `MediaAsset`) | `/pages/home/` | 4+ landscape images (`product1–4.jpg` reusable after rights check) | Image alt text | `SectionMedia` (GAP-12) | CREATE NEW COMPONENT · REQUIRES CMS EXTENSION |
| Services teaser (2 of 5, sticky visual) | `what_we_build` section + `ServiceList` | section eyebrow/title/body; `Service` | ✚ `highlight`; service: `features[4]`, `cta_label`, `visual_type`, number from order | `/pages/home/` → `services` | Visual per service (code-drawn or `Service.image`) | Links to service detail | C-05 with `limit=2` (first 2 by `display_order`) | CREATE NEW COMPONENT · EXTEND EXISTING |
| "Explore All Services" + caption | `TextLink` | `what_we_build.cta_label/url` | ✚ caption (use `items[0]` or `body` tail) | page | — | Internal link | Use cta fields; caption as section `body` second paragraph | EXTEND EXISTING |
| Products teaser (2 rows, phone galleries) | `featured_products` + `WorkRow` | `SectionProduct` picker | products: name, category, summary, logo/accent, screenshots | `/pages/home/` → `featured_products` | Real screenshots (not placeholders) | Product links | C-06 `limit=2` | CREATE NEW COMPONENT · BD-07 |
| Our Work teaser (2 projects, timeline) | `featured_projects` + `WorkRow` | `Project.is_featured` | project: category, title, summary, technologies, cover, ✚ `accent_color` | `/pages/home/` → `featured_projects` | Project covers (genuine only) | Project links | C-07; counts computed | CREATE NEW COMPONENT · BD-08 |
| Why TAVQEN (6 principles) | — | — | ✚ section `why`: items `{title, description, tag, icon, points[3]}`; `cta_label/url` | page | — | — | C-08 | CREATE NEW COMPONENT · REQUIRES CMS EXTENSION (items keys) |
| How TAVQEN (4 steps, serpentine) | `approach` section (Discover/Design/Build/Launch & evolve) | `approach.items` | add item keys `tagline`, `icon`, `accent` | page | — | — | C-09 bound to existing section | MODIFY EXISTING · EXTEND EXISTING |
| Testimonials (5, card deck) | — | — | ✚ Testimonial collection (GAP-05) | ✚ endpoint | Avatars (optional) | Never Review schema unless genuine | **Hide section until BD-02 resolved** | NEEDS BUSINESS DECISION |
| FAQ (search, chips, accordion, CTA card) | Contact `faq` section uses FAQs | `FAQ` collection; ✚ home section `faq` (eyebrow/title/highlight/body, CTA card label/title/text/button) | existing FAQ fields; category chips from distinct `category` | `/faqs/`, page | — | Optional FAQPage schema (S-4) | C-11 | MODIFY EXISTING · EXTEND EXISTING |
| Existing Home sections not in design (`intro`, `studio`, `product_company`, `capabilities`, `philosophy`, `cta`) and the "Start here" grid | Existing | — | — | — | — | — | Hide via `is_visible` or keep as extra blocks | NEEDS BUSINESS DECISION (BD-19) |

## 2. Company (`/about`, design `/company`) — `PageContent(about)`

| Design section | Existing section | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Hero (eyebrow, 3-part H1 with highlight, description, location · Est. year, 2 CTAs, emblem card) | Hero (`PageHero` + About scene) | hero fields | ✚ hero highlight; location from `address`; ✚ `founded_year` (BD-05) | page, settings | Logo + monogram (existing brand files) | H1 | New hero | MODIFY EXISTING · BD-05 |
| Our Story (2 chapters + origin stamp) | `story` section | `story.title/body` | ✚ items `{label, text}` ×2 or 2 paragraphs in `body` | page | — | — | Use `items` (label=title, text=description) | MODIFY EXISTING · BD-05 |
| Vision & Mission | `vision`, `mission` sections | title/body each | ✚ wrapper section `direction` heading (eyebrow/title/highlight/body); each card: badge (eyebrow), headline (title), body | page | — | — | Reuse 2 sections + new header section | EXTEND EXISTING |
| Values (6) | `values` section (5 items) | items | add `icon` key | page | — | — | Bind | MODIFY EXISTING (content BD) |
| What We Build (8 capability tiles) | — | — | ✚ section `capabilities`: items `{title, badge, icon, link?}` | page | — | Internal links (optional to services) | New | CREATE NEW COMPONENT · REQUIRES CMS EXTENSION |
| Looking Ahead (4 goals) | `journey` section (milestones) | items | ✚ section `future` items `{title, category, description, icon}` | page | — | — | New section key | CREATE NEW COMPONENT |
| CTA banner | `cta` section | eyebrow/title/body/cta | existing (+highlight) | page | — | — | U-12 | MODIFY EXISTING |
| Existing `introduction`, `philosophy`, `team` (+Team API) | Existing | — | — | — | — | — | BD-14/BD-19 | NEEDS BUSINESS DECISION |

## 3. Services (`/what-we-build`, design `/services`) — `PageContent(what-we-build)`

| Design section | Existing | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Showcase hero (H1 + highlight, description, 2 CTAs, auto-cycling 5-tab window) | `PageHero` + Build scene | hero fields; `Service` | ✚ hero highlight; service ✚ `short_title`, ✚ `tagline`, ✚ `badge`, ✚ `visual_type` | page, `/services/` | Code-drawn visuals | H1 | C-12 | CREATE NEW COMPONENT · REQUIRES CMS EXTENSION |
| Services & Capabilities (all, sticky visual) | `ServiceExplorer` | `Service` | as Home + `summary` (page variant description from section body) | `/services/` | visuals | Links to details | C-05 full | CREATE NEW COMPONENT |
| Why Founders Choose (4 reasons) | — | — | ✚ section `reasons` items `{title, description, icon}` + footer label | page | — | — | C-13 | CREATE NEW COMPONENT |
| CTA banner | `cta` section | existing | existing | page | — | — | U-12 | MODIFY EXISTING |
| Existing `overview`, `technologies`, `methodology`, `related_projects` | Existing | — | — | — | — | — | BD-19 (technologies could feed stack chips) | NEEDS BUSINESS DECISION |

## 4. Service detail (new `/what-we-build/<slug>`) — `Service` record

| Design section | Existing | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Breadcrumb + service switcher | — | `Service` list | title, number (order) | `/services/` | — | BreadcrumbList (S-1) | Links, not buttons | CREATE NEW COMPONENT |
| Hero card (badge chip, timeline chip, H1, tagline, overview, 3 metrics, CTA, model, animated visual) | — | `Service` | ✚ `badge`, ✚ `timeline`, `title`, ✚ `tagline`, ✚ `overview` (or reuse `description`), ✚ `metrics[3]{value,label}`, ✚ `cta_label` (replaces auto "Start {first word} Project"), ✚ `engagement_model`, ✚ `visual_type` | `/services/<slug>/` | Visual (code-drawn) or `Service.image` | H1, description from `seo_description`/`summary` | New template | CREATE NEW COMPONENT · REQUIRES CMS EXTENSION |
| Challenge vs Architecture | — | `Service` | ✚ `challenge`, ✚ `solution` | detail | — | — | | REQUIRES CMS EXTENSION |
| Deliverables (4) | `deliverables` (title/description) | `Service.deliverables` | existing | detail | — | — | Reuse | REUSE AS-IS |
| Process (4) + Stack | `technologies` (stack) | `Service.technologies` | ✚ `process[4]{title, description}` (number = index) | detail | — | — | | EXTEND EXISTING |
| Related services (3) | `related_projects` (projects) | — | ✚ `related_services` M2M self | detail | — | Internal links (link graph) | | REQUIRES CMS EXTENSION |
| Per-record SEO | `seo_title`, `seo_description` | `Service` | existing; Page-SEO record per path | resolve | `image` as OG | Service schema (S-5) | Engine registration (S-1) | EXTEND EXISTING |

## 5. Products (`/products`) — `PageContent(products)`

| Design section | Existing | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Orbit hero (H1+highlight, description with bold phrase, 2 CTAs, category chips with counts, orbit nodes, spotlight) | `PageHero` + Products scene; filter chips | hero fields; `ProductCategory` (with `product_count`); `Product` | ✚ hero highlight; product `logo`/`accent_color`, `lifecycle_label`, `tagline` | page, `/products/`, `/product-categories/` | Product logos | H1 | C-15; counts from API (fixes "2 catalogued" hard-coding) | CREATE NEW COMPONENT |
| Product gallery (all rows) | `ProductCard` grid | `Product` + screenshots | as Home | `/products/` | Real screenshots | Product links | C-06 full | CREATE NEW COMPONENT · BD-07 |
| Why TAVQEN Products (4 focus steps) | `overview` section | — | ✚ section `principles` items `{title, description, eyebrow, tags[2]}` | page | — | — | EditorialTimeline | CREATE NEW COMPONENT |
| How We Build (6 lifecycle steps + link) | — | — | ✚ section `lifecycle` items `{title, description, icon}` + cta | page | — | — | New | CREATE NEW COMPONENT |
| CTA (2 buttons + note) | `cta` section | eyebrow/title/body/cta | ✚ secondary button + note (GAP-10) | page | — | — | U-12 variant | EXTEND EXISTING |
| Existing `empty` section | Existing | — | — | — | — | — | Keep for empty-state copy | REUSE AS-IS |

## 6. Product detail (`/products/<slug>`) — `Product`

| Design section | Existing | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Back link + version · category chip | Breadcrumbs | `current_version`, `category` | existing | `/products/<slug>/` | — | BreadcrumbList (exists) | | REUSE AS-IS |
| Hero card (icon, category, status chip, H1, tagline, overview, platform chips, 3 stats, 2 CTAs, image + thumbnail gallery) | Detail page | name, tagline, description, lifecycle, platforms, screenshots (caption), logo/cover | ✚ `stats[3]{value,label}`; status mapping (BD-07) | detail | Screenshots with alt text | SoftwareApplication (exists) | Rebuild | MODIFY EXISTING · EXTEND EXISTING |
| Features & Benefits (4) | features list | `features[{title, description}]` | ✚ `benefit` key | detail | — | — | Items editor column | EXTEND EXISTING |
| More products | related | `related_products` | existing | detail (`related`) | logos | Internal links | | REUSE AS-IS |
| "Contact TAVQEN" | `contactHref({about})` | — | — | — | — | — | Keep deep link (topic general) | REUSE AS-IS |
| Verified downloads, product updates | Existing | existing | — | — | — | — | Keep (show only when present) | REUSE AS-IS |

## 7. Our Work (`/projects`, design `/our-work`) — `PageContent(projects)`

| Design section | Existing | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Hero heading | `PageHero` + Projects scene | hero fields | ✚ highlight | page | — | H1 | | MODIFY EXISTING |
| Filter dock (category tabs with counts) | Filter chips (kind/progress/category/search) | `ProjectCategory` + `project_count` | existing (icon optional) | `/project-categories/` | — | Filter state in URL (crawl-safe) | U-18 | MODIFY EXISTING |
| Arc hub / mobile selector | — | `Project` list | ✚ `short_title`; counts computed | `/projects/` | — | — | New; fix mobile overlap | CREATE NEW COMPONENT |
| Project cards | `ProjectCard` | `Project` | category, title, summary, technologies, cover, ✚ `accent_color` | `/projects/` | Covers (genuine) | Links | | MODIFY EXISTING · BD-08 |
| Empty state | `empty` section | existing | existing | page | — | — | | REUSE AS-IS |
| Next Step CTA | `cta` section | existing | (+highlight) | page | — | — | U-13 | MODIFY EXISTING |

## 8. Project detail (`/projects/<slug>`) — `Project`

| Design section | Existing | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Back link, centred hero (category, H1, description) | Detail page | title, category, summary | existing | `/projects/<slug>/` | — | BreadcrumbList | | MODIFY EXISTING |
| Overview + image (number, title, description, Key Impact, stack) | Case-study fields | description, technologies, cover | ✚ `impact` (BD-08: or editorial use of `results`) | detail | Cover | — | Remove duplicate title/description (Phase 1 §3) | EXTEND EXISTING |
| Stats (3) | — | — | ✚ `stats[3]{label,value}` | detail | — | — | U-24 | REQUIRES CMS EXTENSION |
| CTA card | — | — | static template copy with `{title}` | — | — | — | Static | CREATE NEW COMPONENT |
| Existing challenge/solution/results/gallery/case study/live link | Existing | existing | — | — | Gallery | — | Keep below design blocks when present (adds the depth Phase 1 found missing) | REUSE AS-IS |

## 9. Careers (`/careers`) — `PageContent(careers)` + `JobOpening`

| Design section | Existing | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Header (should be H1) | `PageHero` | hero fields | ✚ highlight | page | — | H1 (fixes Phase 1 missing H1) | | MODIFY EXISTING |
| Perks (4) | `why` section (4 items) | items | add `icon` | page | — | — | Bind | MODIFY EXISTING · BD-04 |
| Open Positions header + department tabs | `openings` section; jobs list | `JobOpening.department` | departments derived (distinct) | `/careers/` | — | — | | MODIFY EXISTING |
| Role list + inspector (code, dept, title, location, type, experience, compensation, summary, responsibilities, stack) | `JobRow`, `JobDetailPage` | `JobOpening` | ✚ `code`, ✚ `experience`, ✚ `compensation`, ✚ `tech_stack`; existing title/location/type/summary/responsibilities | `/careers/`, `/careers/<slug>/` | — | JobPosting on detail pages (keep `/careers/<slug>`) | New board; inspector links to detail | EXTEND EXISTING · BD-04 |
| "Don't see your role?" card + Pitch Yourself | `open_application` section | existing | existing | page | — | — | General application (no opening) | REUSE AS-IS |
| Quick-apply form + confirmation | `ApplicationForm` | — | résumé + consent required (BD-10) | `POST /applications/` | — | — | Restyle existing form | MODIFY EXISTING · BD-10 |
| Existing `culture`, `approach`, `internships` | Existing | — | — | — | — | — | BD-19 | NEEDS BUSINESS DECISION |

## 10. Start a Project (`/contact`, design `/start-a-project`) — `PageContent(contact)`

| Design section | Existing | CMS source | Required fields | API | Media | SEO | Approach | Class. |
|---|---|---|---|---|---|---|---|---|
| Hero (H1 + highlight, 2 buttons, portal illustration with labels) | `PageHero` + Contact scene | hero fields | ✚ highlight; illustration labels static | page | Decorative SVG | H1, ContactPage | New hero | MODIFY EXISTING · BD-16 (labels) |
| Inquiry form | `InquiryForm` (`start_project` section) | `start_project` section title/body | Budget options, service options (BD-09); response-time chip text (BD-16) | `POST /inquiries/`, `/services/` (service options from CMS) | — | — | Restyle; services chips from `Service` records | MODIFY EXISTING · BD-09 |
| Direct channels (email, phone, WhatsApp, HQ) | `details` section + settings | `contact_email`, `phone`, `address` | ✚ `whatsapp_number` | settings | — | Optional ContactPoint (setting exists) | | EXTEND EXISTING |
| Call card (status chip, heading, text, call/WhatsApp buttons, office hours) | — | — | ✚ section `call` (eyebrow/title/body); ✚ `office_hours` setting; booking URL only if BD-17 | page, settings | — | — | | CREATE NEW COMPONENT · BD-17 |
| Existing `general`, `collaboration`, `faq` sections | Existing | — | — | — | — | — | BD-19 (FAQ moves to Home in design) | NEEDS BUSINESS DECISION |

## 11. Section key inventory to seed (✚ new keys, Option A page keys)

| Page key | Existing keys (keep) | New keys ✚ |
|---|---|---|
| home | intro, studio, product_company, what_we_build, featured_products, featured_projects, capabilities, approach, philosophy, cta | `hero_showcase`, `why`, `testimonials` (hidden until BD-02), `faq` |
| about | introduction, story, mission, vision, values, philosophy, team, journey, cta | `direction`, `capabilities`, `future` |
| what-we-build | overview, technologies, methodology, related_projects, cta | `reasons` |
| products | overview, empty, cta | `principles`, `lifecycle` |
| projects | empty, cta | — |
| careers | culture, why, approach, openings, internships, open_application | — |
| contact | start_project, general, collaboration, details, faq | `call` |

New sections are created with structural headings only (eyebrow/title placeholders approved by the owner); **design copy flagged in `CONTENT_AND_ASSET_MAPPING.md` must not be seeded**.
