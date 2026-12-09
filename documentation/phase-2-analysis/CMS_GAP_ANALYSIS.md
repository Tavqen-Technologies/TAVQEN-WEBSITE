# CMS Gap Analysis

**Central deliverable.** Each repeatable collection and each cross-cutting requirement identified in Phase 1 (`CMS_INTEGRATION_REQUIREMENTS.md` §0 and §10) is verified against the **actual** CMS (models, serializers, viewsets, CMS screens, public consumers — traced in source; local data checked read-only).

Principles applied:
1. **Reuse before extend, extend before create.** No duplicate model unless proven necessary.
2. **CMS manages content, not layout.** Fixed design structure and template labels stay in React components.
3. **Small repeatable lists that belong to one page section** (principles, steps, values, perks…) use the existing `PageSection.items` JSON, not new tables — the backend already accepts extra keys; only the CMS items editor needs enhancement.
4. **First-class records** (things with their own URL, SEO, relations or publication) use models.
5. **Additive migrations only.**

---

## 1. Collections (Phase 1 §10 — 19 collections + sub-collections)

| # | Collection | Existing model | Existing fields (relevant) | CMS status | New design requirements | Missing fields (verified) | API status | Proposed action |
|---|---|---|---|---|---|---|---|---|
| 1 | **Services** | `services.Service` | title, slug, summary, description, icon (8 choices, no AI), image, technologies, deliverables `[{title,description}]`, related_projects, SEO, publication, order | EXISTS BUT NEEDS MODIFICATION | Card: number, title, short description, 4 feature bullets, CTA label, icon, visual. Showcase: short/tab title, window title, tagline, badge. Detail: badge, tagline, overview, challenge, solution, timeline, engagement model, 3 metrics, 4 deliverables, 4 process phases, tech stack, 3 related services, SEO. Footer/contact-form label variants | `short_title`, `badge`, `tagline`, `overview`*, `challenge`, `solution`, `timeline`, `engagement_model`, `metrics` (JSON `[{value,label}]`), `features` (string list), `process` (JSON `[{title,description}]`), `cta_label`, `visual_type` (choice), `related_services` (M2M self); `ai` icon choice. (*or reuse `description`) | List + retrieve by slug ✅; detail page ❌; SEO route ❌ | **EXTEND** `Service` (GAP-04) + new detail route + SEO engine registration (S-1). Footer/contact label variants are **not** modelled — use `title`/`short_title` (R-21 "don't model unrendered variants") |
| 2 | **Products** | `products.Product` (+ `ProductScreenshot`) | name, slug, tagline, summary, description, category, lifecycle, platforms, features `[{title,description}]`, download_links (verified), website_url, current_version, logo, cover, accent_color, is_featured, related_products, screenshots (caption), SEO | EXISTS AND WORKS (minor gaps) | name, category label, status, version, short description, overview, platforms, 3 stats, 4 features with **benefit**, hero image, gallery (title), phone cards, icon/gradient, related, SEO | `stats` (JSON `[{value,label}]`); feature `benefit` key (no migration). Phone-card taglines/badges **not modelled** (placeholder content — use screenshots + captions). Status "Beta/Planned" ↔ lifecycle mapping (BD-07) | ✅ | **EXTEND** lightly (GAP-06) |
| 3 | **Product categories** | `products.ProductCategory` | name, slug, description, order; API `product_count` | EXISTS AND WORKS | label, key, computed counts | none | ✅ | **REUSE** |
| 4 | **Client projects** | `projects.Project` (+ `ProjectImage`, `CaseStudy`) | title, slug, summary, description, kind, progress, category, client_name, year, technologies, challenge, solution, results, live_url, repository_url, cover, gallery, is_featured, SEO | EXISTS BUT NEEDS MODIFICATION | slug, number (computed), title, category + accent, short title, description, impact, cover, tech stack, 3 stats, button text, featured | `short_title`, `impact` (or editorial mapping to `results` — BD-08), `stats` (JSON `[{label,value}]`), `accent_color`. Button text → static label | ✅ | **EXTEND** (GAP-07); records blocked by BD-08 |
| 5 | **Project categories** | `projects.ProjectCategory` | name, slug, description, order; API `project_count` | EXISTS AND WORKS | label, icon, computed count | `icon` optional (can be frontend map by slug) | ✅ | **REUSE** |
| 6 | **Testimonials** | — | — | DOES NOT EXIST | quote, author, role/company, label, rating, avatar, order, published | entire model | ❌ | **CREATE only if BD-02 confirms genuine, consented testimonials** (GAP-05): `cms.Testimonial(PublishableModel)` — quote, author_name, author_role, company, avatar (Media), `consent_confirmed` (bool, required to publish), optional `source_url`; **no rating/“Verified” label unless the owner can evidence it**. Register resource `testimonials`. Otherwise **do not build** and hide the section |
| 7 | **FAQs** | `cms.FAQ` | question, answer, category (free text), order, publication | EXISTS AND WORKS | order/number, category, question, answer (rich text) | none (answers are plain text paragraphs — acceptable) | ✅ `?category=` | **REUSE** |
| 8 | FAQ categories | (free text on `FAQ.category`) | — | PARTIALLY (derived) | chip labels | none — derive distinct categories client-side; order by first appearance | ✅ | **REUSE** (no new model) |
| 9 | Principles (Why TAVQEN, 6) | `PageSection` | eyebrow/title/body/items(title, description)/cta | PARTIALLY | number, tag, title, description, 3 points, icon | item keys `tag`, `icon`, `points[]` | ✅ (items pass through) | **EXTEND** items editor (GAP-03); new section `home/why` |
| 10 | Process steps (How TAVQEN, 4) | `PageSection` `home/approach` (4 items exist) | items(title, description) | EXISTS BUT NEEDS MODIFICATION | number, title, tagline, description, icon, accent | item keys `tagline`, `icon`, `accent` | ✅ | **REUSE** section + GAP-03 |
| 11 | Founder reasons (4) | `PageSection` | — | DOES NOT EXIST (as section) | number, title, description, icon; footer label | item key `icon` | ✅ | New section `what-we-build/reasons` + GAP-03 |
| 12 | Product principles (4) | `PageSection` | — | DOES NOT EXIST (as section) | eyebrow, title, description, 2 tags | item keys `eyebrow`, `tags[]` | ✅ | New section `products/principles` + GAP-03 |
| 13 | Lifecycle steps (6) | `PageSection` | — | DOES NOT EXIST (as section) | number, title, summary, icon | item key `icon` | ✅ | New section `products/lifecycle` + GAP-03 |
| 14 | Company values (6) | `PageSection` `about/values` (5 items) | items(title, description) | EXISTS BUT NEEDS MODIFICATION | number, title, description, icon | item key `icon` | ✅ | **REUSE** + GAP-03 |
| 15 | Capability tiles (8) | `PageSection` (`home/capabilities` exists with 6 different items) | items | PARTIALLY | badge, title, icon, optional link | item keys `badge`, `icon`, `url` | ✅ | New section `about/capabilities` + GAP-03 |
| 16 | Future goals (4) | `PageSection` (`about/journey` = milestones) | items | PARTIALLY | number, category, description, icon | item keys `category`, `icon` | ✅ | New section `about/future` + GAP-03 |
| 17 | **Job roles** | `careers.JobOpening` | title, slug, department, location, employment_type, workplace, summary, description, responsibilities, requirements, nice_to_have, closes_on, SEO | EXISTS BUT NEEDS MODIFICATION | code, department, title, location, type, experience range, compensation, summary, responsibilities, tech stack, icon, open flag, order | `code`, `experience`, `compensation` (BD-04), `tech_stack` (string list), `icon` (optional; frontend map by department acceptable) | ✅ (list filters `department`) | **EXTEND** (GAP-08) |
| 18 | Departments | (free text `JobOpening.department`) | — | PARTIALLY (derived) | key, label | none — derive distinct values | ✅ | **REUSE** |
| 19 | Perks (4) | `PageSection` `careers/why` (4 items) | items(title, description) | EXISTS BUT NEEDS MODIFICATION | title, description, icon | item key `icon` | ✅ | **REUSE** + GAP-03 |
| 20 | Hero showcase images (4) | — (`PageSection.image` is single) | — | DOES NOT EXIST | ordered images with alt, optional link | ordered media list on a section | ❌ | **CREATE** `cms.SectionMedia(section, media, caption, url, display_order)` mirroring `ProductScreenshot`/`ProjectImage`, reusing `sync_gallery`/`gallery_representation` and the CMS `gallery` field type (GAP-12) |
| 21 | Story chapters (2) | `PageSection` `about/story` | title/body | PARTIALLY | label + text ×2 | items `{title, description}` (existing shape) | ✅ | **REUSE** (items) |
| 22 | Navigation / footer / social links | `cms.NavigationItem`, `SiteSettings.social_links` | label, url, location, group, order, active, new tab; socials label/url | EXISTS AND WORKS | header items, header CTA, footer columns with per-link badge, socials | `NavigationItem.badge` (optional, BD-15) | ✅ | **REUSE** (+ optional GAP-09) |
| 23 | Form submissions — inquiries | `inquiries.ProjectInquiry` (+ CRM lead) | see `API_AND_INTEGRATION_ANALYSIS.md §3.1` | EXISTS AND WORKS | name, email, phone, company, budget, services[], message, source page | multi-service list and `ai` project type (BD-09) | ✅ | **REUSE**; GAP-11 per BD-09 |
| 24 | Form submissions — applications | `careers.JobApplication` | see §3.2 | EXISTS AND WORKS | name, email, portfolio URL, experience, message, role | experience (fold into message or optional field) | ✅ | **REUSE**; design form adds résumé + consent (BD-10) |

## 2. Cross-cutting requirements (Phase 1 G-1 … G-14)

| ID | Requirement | Existing capability | Status | Gap / action |
|---|---|---|---|---|
| G-1 | Global site settings (legal name, short name, logos, favicons, email, phone, WhatsApp, address, office hours, founded year) | `SiteSettings` (site_name, contact/careers email, phone, address, socials); `SEOGlobalSettings.organization_legal_name`, `organization_logo`; brand files in `public/brand` | EXISTS BUT NEEDS MODIFICATION | **GAP-01:** add `whatsapp_number`, `office_hours`, `availability_text`; `founded_year` only if BD-05 confirms; legal name: reuse `SEOGlobalSettings.organization_legal_name` (expose read-only in public settings) rather than a duplicate field |
| G-2 | Main navigation menu with active mapping | `NavigationItem(header)` + `NavLink` | EXISTS AND WORKS | Parent-active mapping for detail routes is frontend logic |
| G-3 | Header CTA (label + destination) | CTA derived from `/contact` nav item | EXISTS AND WORKS (implicit) | Optional: explicit "is CTA" flag — not needed |
| G-4 | Footer (description, availability, socials, columns with badges, legal bar, legal links) | footer_text, footer_note, accepting_projects, nav footer/legal, socials, published-legal filter | EXISTS BUT NEEDS MODIFICATION | GAP-01 (availability text), GAP-09 (badges, optional) |
| G-5 | Section header block (eyebrow, icon, title, highlight, suffix, description, alignment, level) | `PageSection` eyebrow/title/body; `PageContent` hero_eyebrow/hero_title/hero_subtitle | PARTIALLY | **GAP-02:** add `PageSection.highlight` and `PageContent.hero_highlight` (CharField, blank). Icon, suffix, alignment, level stay in components (layout, not content) |
| G-6 | CTA banner block (eyebrow, heading, text, primary + optional secondary button, note) | Section eyebrow/title/body/cta_label/cta_url (`CtaBand`) | PARTIALLY | **GAP-10:** secondary button + note — add `secondary_label`, `secondary_url`, `note` to `PageSection` (additive) *or* store in `items[0]`; recommendation: fields (clearer for editors, used on ≥3 pages) |
| G-7 | Single source of truth for services | `Service` | EXISTS AND WORKS | Components must read `Service` only (no hard-coded copies) |
| G-8 | Single source of truth for products | `Product` | EXISTS AND WORKS | Same |
| G-9 | Media library with alt text | `MediaAsset` + Image SEO screen | EXISTS AND WORKS | Content: alt text missing on all local assets |
| G-10 | Per-page and per-record SEO via existing engine | Page SEO workspace + record SEO fields | EXISTS AND WORKS for pages/products/projects/jobs/legal | **Services: missing route kind** (S-1) |
| G-11 | Slugs/URLs per record + redirects for aliases | `SluggedMixin`; `RedirectRule`; slug-change signal | EXISTS AND WORKS | Add `Service` to slug-change signal; seed alias redirects as data |
| G-12 | Structured data (Organization, ContactPoint, Service, SoftwareApplication, FAQPage, JobPosting, Breadcrumb, Review-if-genuine) | Organization, WebSite, ContactPoint (toggle), SoftwareApplication, JobPosting, BreadcrumbList, page types; custom JSON-LD | EXISTS BUT NEEDS MODIFICATION | Optional `FAQPage` (S-4) and `Service` (S-5); Review never auto-generated |
| G-13 | Form handling (store/email, editable success messages, spam protection, consent) | Inquiries/applications stored, e-mailed, CRM, honeypot, throttling, consent on applications | EXISTS BUT NEEDS MODIFICATION | Success messages are hard-coded (GAP-14, optional section fields); inquiry consent/privacy note text needed once privacy policy exists (BD-12) |
| G-14 | Status/visibility flags (draft/published, featured on home, display order) | `PublishableModel`, `is_visible`, `is_featured`, `SectionProduct` ordering | EXISTS AND WORKS | Services teaser: first N by `display_order` (no new flag) — GAP-13 resolved without schema change |

## 3. Gap register

| GAP | Description | Layer | Migration | Priority | Blocked by |
|---|---|---|---|---|---|
| GAP-01 | `SiteSettings`: `whatsapp_number`, `office_hours`, `availability_text` (+ `founded_year` if confirmed); expose legal name from SEO settings | Model, serializer, CMS settings form, public consumers | Yes (additive) | High | BD-05, BD-06, BD-15, BD-17 (values only) |
| GAP-02 | `PageSection.highlight`, `PageContent.hero_highlight` | Model, serializers, CMS fields, engine `h1` | Yes | High | — |
| GAP-03 | CMS items editor supports per-section item schemas (extra keys: icon, tag, tagline, badge, category, eyebrow, accent, url, points[], tags[]) with an icon picker | Frontend CMS (`admin/fields.tsx`, `PagesEditor.tsx`, a section-schema map) + optional serializer validation | **No** | High | — |
| GAP-04 | `Service` detail fields + `related_services` + `ai` icon + detail route | Model, serializers, CMS resource, public page, engine | Yes | High | BD-01 (URL), BD-03 (lineup) |
| GAP-05 | `Testimonial` model + resource + endpoint + CMS screen | New | Yes | Conditional | **BD-02** |
| GAP-06 | `Product.stats`; feature `benefit` key; lifecycle mapping | Model, serializer, CMS items columns | Yes (stats) | Medium | BD-07 (statuses) |
| GAP-07 | `Project.short_title`, `impact`, `stats`, `accent_color` | Model, serializers, CMS | Yes | Medium | BD-08 |
| GAP-08 | `JobOpening.code`, `experience`, `compensation`, `tech_stack` (+ optional `icon`) | Model, serializers, CMS | Yes | Medium | BD-04 |
| GAP-09 | `NavigationItem.badge` | Model, serializer, CMS, Footer | Yes | Low | BD-15 |
| GAP-10 | CTA secondary button + note on `PageSection` | Model, serializer, CMS | Yes | Low | — |
| GAP-11 | Inquiry services list and/or `ai` project type; INR budget options | Model choice/field, serializer, form | Possibly | High | **BD-09** |
| GAP-12 | `SectionMedia` ordered media per section | New through-model, serializer, CMS gallery field in section editor, engine images | Yes | Medium | — |
| GAP-13 | Services teaser count | Frontend (`limit=2`) | No | — | — |
| GAP-14 | Editable form success messages | Optional section fields on contact/careers | No (reuse section body) | Low | BD-16 (copy) |
| GAP-15 | Page editor "add section" UI | Frontend CMS (optional; sections are seeded) | No | Low | — |
| GAP-16 | Permission resource + admin access map for `testimonials` | `core/access.py`, `admin/access.ts` | No | Conditional | BD-02 |

## 4. Proposed schema changes (all additive)

| Model | Field | Type | Default |
|---|---|---|---|
| `cms.SiteSettings` | `whatsapp_number` | CharField(40) | blank |
| | `office_hours` | CharField(160) | blank |
| | `availability_text` | CharField(120) | blank |
| | `founded_year` *(only if BD-05)* | PositiveSmallIntegerField null | null |
| `cms.PageContent` | `hero_highlight` | CharField(120) | blank |
| `cms.PageSection` | `highlight` | CharField(120) | blank |
| | `secondary_label`, `secondary_url`, `note` | CharField(60/300/240) | blank |
| `cms.SectionMedia` *(new)* | `section` FK, `media` FK, `caption`, `url`, `display_order`; unique (section, media) | — | — |
| `cms.NavigationItem` | `badge` *(optional)* | CharField(20) | blank |
| `services.Service` | `short_title` (60), `badge` (60), `tagline` (160), `overview` (Text), `challenge` (Text), `solution` (Text), `timeline` (40), `engagement_model` (120), `cta_label` (60) | Char/Text | blank |
| | `features` | JSON string list | `[]` |
| | `metrics`, `process` | JSON list | `[]` |
| | `visual_type` | CharField choices (mobile/web/ai/custom/game/none) | "" |
| | `related_services` | M2M self (non-symmetrical) | — |
| | `icon` choices | + `("ai", "AI")` | — |
| `products.Product` | `stats` | JSON list | `[]` |
| `projects.Project` | `short_title` (60), `impact` (Text), `accent_color` (7) | Char/Text | blank |
| | `stats` | JSON list | `[]` |
| `careers.JobOpening` | `code` (20), `experience` (40), `compensation` (60) | Char | blank |
| | `tech_stack` | JSON string list | `[]` |
| `inquiries.ProjectInquiry` *(BD-09)* | `services` JSON list and/or `ProjectType` + `ai` | — | `[]` |
| `cms.Testimonial` *(BD-02 only)* | quote, author_name, author_role, company, avatar FK, consent_confirmed, source_url + `PublishableModel` | — | — |

Validators: reuse `validate_string_list`, `validate_feature_list`; add `validate_value_label_list` for `metrics`/`stats` (each entry needs `value` and `label`).

## 5. What NOT to build

| Temptation | Why not |
|---|---|
| A page builder / block system | Design is a fixed layout; existing keyed sections cover all content |
| Separate models for principles, values, perks, goals, steps, reasons, tiles | They are single-page, short lists; `PageSection.items` already stores them with ordering and visibility |
| A second Services or Products collection for "showcase"/"footer"/"contact form" variants | One record per service/product; variants come from `short_title`/`title` |
| Phone-card tagline models | Content is placeholder (Phase 1 A3); use screenshots + captions |
| A second SEO engine or SEO fields on new models beyond `SeoFieldsMixin` | Engine + Page-SEO records already cover every path |
| Department/FAQ-category tables | Derived from existing free-text fields |
| A booking/scheduling system | Not specified; BD-17 |
| Global "template label" editing for service-detail headings | Layout copy; keep in components |
