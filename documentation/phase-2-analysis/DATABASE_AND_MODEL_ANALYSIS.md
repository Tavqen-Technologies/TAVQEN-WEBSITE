# Database and Model Analysis

**No database command that changes state was executed.** The local database `backend/db.sqlite3` was inspected with Python's `sqlite3` module opened as `file:db.sqlite3?mode=ro&immutable=1` (read-only, no locks, no WAL/SHM writes). Personal data (e-mail addresses, names in submissions) was not extracted.

---

## 1. Database engine and state

| Item | Value |
|---|---|
| Engine | SQLite 3 (`django.db.backends.sqlite3`), WAL journal, `foreign_keys=ON`, `transaction_mode=IMMEDIATE` |
| File | `backend/db.sqlite3` (≈2.0 MB, modified 2026-11-28), git-ignored |
| Backups present | 8 dated files `db.sqlite3.backup-2026-11-2x-*` (1 tracked in git, 7 untracked) |
| Tables | 81 |
| Migrations | 24 migration files; all recorded as applied in `django_migrations` (Verified (data)) |
| PostgreSQL | Documented path in `DATABASE.md`; not in use |
| Production DB | **Unknown / not available.** `PROJECT_PROGRESS.md` says the site is not deployed |

### 1.1 Migration inventory

| App | Migrations |
|---|---|
| accounts | `0001_initial`, `0002_alter_user_role`*, `0003_team_roles_and_extra_permissions`* |
| audit | `0001_initial` |
| careers | `0001_initial` |
| client_portal | `0001_initial`*, `0002_clientproject_assigned_staff`*, `0003_phase2_portal`* |
| cms | `0001_initial`, `0002_section_products`, `0003_page_seo_workflow`* |
| crm | `0001_initial`*, `0002_import_existing_inquiries`*, `0003_lead_archive_activity_followups`* |
| inquiries | `0001_initial` |
| media_library | `0001_initial`, `0002_mediaasset_is_decorative`* |
| products, projects, services, team | `0001_initial` |
| proposals | `0001_initial`* |
| seo | `0001_initial`*, `0002_seo_tasks`* |

\* = file is **untracked in Git** (exists only in the working tree). Any Phase 3 migration will depend on these; they must be committed first (R2-01).

## 2. Row counts (local database, Verified (data))

| Table | Rows | Table | Rows |
|---|---|---|---|
| cms_pagecontent | 7 | products_product | 4 |
| cms_pagesection | 40 | products_productcategory | 4 |
| cms_sectionproduct | 1 | products_productscreenshot | 1 |
| cms_navigationitem | 15 | products_productupdate | 1 |
| cms_faq | 5 | projects_project | 2 |
| cms_legalpage | 2 (both draft) | projects_projectcategory | 5 |
| cms_sitesettings | 1 | projects_projectimage | 2 |
| cms_seosettings | **0** | projects_casestudy | 1 |
| seo_seoglobalsettings | 1 | services_service | 8 |
| seo_redirectrule | **0** | team_teammember | 1 |
| seo_robotstxtversion | 0 (default robots served) | careers_jobopening | 1 |
| seo_seoissue / seoauditrun / seotask | 0 / 0 / 0 | careers_jobapplication | 0 |
| media_library_mediaasset | 4 | inquiries_projectinquiry | 3 |
| accounts_user | 6 (2 super admin, 1 editor, 3 client) | audit_auditlog | 97 |
| crm_lead | 3 | proposals_proposal | 1 |
| client_portal_clientorganization | 3 | django_session | 8 |

## 3. Model catalogue (content-relevant)

Legend: **CMS** = editable in the React CMS · **Public** = used by the public website · **Change** = needed for the new design.

### 3.1 Abstract bases (`apps/core/models.py`)

| Model | Fields | Notes |
|---|---|---|
| `TimeStampedModel` | `created_at` (indexed), `updated_at` | |
| `PublishableModel` | `status` (draft/published/archived, indexed), `published_at`, `display_order` (indexed), `created_by`, `updated_by` | Default ordering `display_order, -created_at`; `objects.published()` |
| `SluggedMixin` | `slug` (unique, max 140, auto from `slug_source`) | Unique-suffix generation |
| `SeoFieldsMixin` | `seo_title` (70), `seo_description` (180) | Default SEO used by the engine when no Page-SEO record exists |

### 3.2 CMS (`apps/cms/models.py`)

| Model | Purpose | Important fields | Relationships | CMS | Public | Change for design |
|---|---|---|---|---|---|---|
| `SiteSettings` (singleton pk=1) | Brand, contact, footer, default SEO | `site_name` (default "Tavqen Technology"), `tagline`, `description`, `contact_email`, `careers_email`, `phone`, `address`, `social_links` (JSON link list), `footer_text`, `footer_note`, `default_seo_title/description`, `default_og_image`, `google_site_verification`, `accepting_projects` | FK `MediaAsset` | ✅ Settings | ✅ Footer, contact, Seo fallback | **Extend:** `whatsapp_number`, `office_hours`, `availability_text`; optionally `founded_year`/`legal_name` (BD-05/BD-06); reuse `SEOGlobalSettings.organization_legal_name` where possible |
| `NavigationItem` | Header, footer and legal links | `label`, `url`, `location` (header/footer/legal), `group` (footer column), `display_order`, `is_active`, `open_in_new_tab` | — | ✅ Navigation & footer | ✅ Navbar, Footer | **Optional extend:** `badge` text for footer chips ("Hiring", "App", "In Dev") (BD-15) |
| `PageContent` | One record per public page (7 keys) | `key` (unique, choices `home, what-we-build, products, projects, about, careers, contact`), `title`, `hero_eyebrow`, `hero_title`, `hero_subtitle`, `hero_cta_label/url`, `hero_secondary_label/url`, `og_image`, SEO mixin, publication | has many `PageSection` | ✅ Pages & sections | ✅ every page via `/pages/<key>/` | **Reuse.** No new key needed if URLs are preserved (BD-01 option A); hero highlight phrase needs `hero_highlight` or the section-highlight convention |
| `PageSection` | Keyed block inside a page | `page` FK, `key` (unique per page), `eyebrow`, `title`, `body`, `items` (JSON list of dicts), `cta_label/url`, `image`, `display_order`, `is_visible`, `products` M2M via `SectionProduct` | FK PageContent, FK MediaAsset | ✅ (inline in page editor) | ✅ `sections` dict keyed by `key` | **Extend:** `highlight` (gradient phrase); optional ordered section media (`SectionMedia`) for hero showcase images; richer `items` keys (no migration) |
| `SectionProduct` | Ordered product selection for a section | `section`, `product`, `position` (unique section+product) | — | ✅ Featured-products picker | ✅ Home featured products | Reuse |
| `FAQ` | Q&A | `question`, `answer`, `category` (free text, indexed), publication | — | ✅ FAQs | ✅ Contact page (all published FAQs) | **Reuse as-is**; categories derived from distinct values |
| `LegalPage` | Privacy/terms | `title`, `slug`, `body` (markdown-like), `effective_date`, SEO, publication | — | ✅ Legal pages | ✅ `/legal/<slug>`; footer shows only published | Reuse (content needed — BD-12) |
| `SEOSettings` | Per-path SEO working copy + `live` snapshot | `path` (unique), title, description, canonical, OG/Twitter fields, robots directives, `custom_json_ld`, focus/secondary keywords, notes, workflow fields, `live` JSON | FK MediaAsset ×2, User ×5 | ✅ SEO workspace | ✅ via engine | Reuse; **0 records locally** |

### 3.3 Services (`apps/services/models.py`)

| Model | Fields | Relationships | CMS | Public | Change |
|---|---|---|---|---|---|
| `Service` (Slugged, Publishable, SEO) | `title`, `summary` (300), `description`, `icon` (choices web/mobile/software/game/design/api/cloud/product), `image`, `technologies` (string list), `deliverables` (feature list) | FK MediaAsset; M2M `Project` (`related_projects`) | ✅ Services | ✅ Home list, What We Build explorer (`/what-we-build#slug`) | **Extend** for service detail pages: `short_title`, `badge`, `tagline`, `overview`, `challenge`, `solution`, `timeline`, `engagement_model`, `metrics` (JSON value/label), `features` (string list — 4 card bullets), `process` (JSON number/title/description), `cta_label`, `visual_type` (choice), `related_services` (M2M self). `icon` needs an `ai` choice (no AI icon today). Existing `deliverables` (title/description) maps 1:1 to the design's deliverables; `technologies` maps to tech stack |

### 3.4 Products (`apps/products/models.py`)

| Model | Fields | CMS | Public | Change |
|---|---|---|---|---|
| `ProductCategory` (Slugged) | `name` (unique), `description`, `display_order` | ✅ | ✅ filter chips | Reuse (category names are a BD-07 content decision) |
| `Product` (Slugged, Publishable, SEO) | `name`, `tagline`, `summary`, `description`, `category`, `lifecycle` (in_development/coming_soon/available/discontinued), `platforms`, `features` (title/description list), `download_links` (verified-only), `website_url`, `current_version`, `logo`, `cover`, `accent_color`, `is_featured`, `related_products` (M2M self, symmetrical) | ✅ | ✅ list/detail | **Extend:** `stats` (JSON value/label, 3); features gain optional `benefit` key (JSON, no migration). Design status "Beta"/"Planned" vs existing lifecycle → map or add choices (BD-07) |
| `ProductScreenshot` | `product`, `media`, `caption`, `display_order` (unique product+media) | ✅ gallery | ✅ gallery | Reuse; design shot title→`caption` (subtitle optional; not rendered in design) |
| `ProductUpdate` (Publishable) | `product`, `title`, `version`, `body`, `released_on` | ✅ | ✅ detail "updates" | Not in design — keep |

### 3.5 Projects (`apps/projects/models.py`)

| Model | Fields | CMS | Public | Change |
|---|---|---|---|---|
| `ProjectCategory` (Slugged) | `name`, `description`, `display_order` | ✅ | ✅ filters | Reuse (design categories Web & Mobile/FinTech/Healthcare/E-Commerce are content) |
| `Project` (Slugged, Publishable, SEO) | `title`, `summary`, `description`, `kind` (client/internal/experimental), `progress`, `category`, `client_name`, `year`, `technologies`, `challenge`, `solution`, `results` ("verified outcomes only"), `live_url`, `repository_url`, `cover`, `is_featured` | ✅ | ✅ list/detail, home featured (max 4) | **Extend:** `short_title`, `impact` (or editorial mapping to `results`/`solution` — BD-08), `stats` (JSON label/value), `accent_color` |
| `ProjectImage` | gallery with caption | ✅ | ✅ | Reuse |
| `CaseStudy` (Publishable, 1:1 Project) | `title`, `overview`, `sections` JSON | ✅ | ✅ project detail | Not in design — keep |

### 3.6 Careers (`apps/careers/models.py`)

| Model | Fields | CMS | Public | Change |
|---|---|---|---|---|
| `JobOpening` (Slugged, Publishable, SEO) | `title`, `department` (free text), `location`, `employment_type`, `workplace`, `summary`, `description`, `responsibilities`, `requirements`, `nice_to_have`, `closes_on` | ✅ | ✅ `/careers`, `/careers/<slug>`, JobPosting schema | **Extend:** `code` ("ENG-01"), `experience` ("3–6 Years"), `compensation` (text — only if BD-04 approves publishing salaries), `tech_stack` (string list), optional `icon` |
| `JobApplication` | `opening`, `position`, `name`, `email`, `phone`, `resume` (**required**, private), `portfolio_url`, `linkedin_url`, `cover_message` (min 20), `status`, `internal_notes`, IP/UA | ✅ inbox | ✅ form | Keep; design form must add résumé + consent (BD-10) or backend must relax `resume` |

### 3.7 Inquiries (`apps/inquiries/models.py`)

| Model | Fields | Change |
|---|---|---|
| `ProjectInquiry` | `inquiry_type` (project/general/collaboration), `name`, `email`, `phone`, `company`, `project_type` (web/mobile/software/game/design/backend/cloud/product/other — **no AI**), `description` (min 20), `budget_range` (free text 60), `timeline`, `reference_url`, `preferred_contact`, `status`, `internal_notes`, IP/UA | Design sends a **multi-select** of services and an INR budget. Options in BD-09: (a) single `project_type` + add `ai` choice; (b) add `services` JSON list (additive). Budget INR strings fit `budget_range` (60 chars) |

### 3.8 Media (`apps/media_library/models.py`)

| Model | Fields | Change |
|---|---|---|
| `MediaAsset` | `file` (ImageField, width/height), `title`, `alt_text`, `caption`, `is_decorative`, `original_filename`, `mime_type`, `size_bytes`, `uploaded_by` | Reuse. **4 local assets, none with alt text** (Verified (data)) |

### 3.9 Team (`apps/team/models.py`)
`TeamMember` (name, position, biography, photo, skills, social_links, is_founder). Used on About. The new design has **no team section** — keep the model and API untouched; whether the redesigned Company page shows a team block is BD-14.

### 3.10 SEO (`apps/seo/models.py`)
See `SEO_ENGINE_ANALYSIS.md`. `SEOGlobalSettings` (singleton), `RedirectRule` (unique `source_path`, destination, 301/302/410, hits), `RobotsTxtVersion`, `SEOAuditRun`, `SEOIssue`, `SearchPerformanceImport/Row`, `SEOTask`, `SEOTaskComment`. No change required except optionally `sitemap_include_services`.

### 3.11 Staff-only systems (untouched)
`accounts.User`, `audit.AuditLog`, `crm.*` (Lead, LeadActivity, LeadStatusChange, LeadAssignment, FollowUp), `proposals.*` (Proposal and children, templates, settings, taxes), `client_portal.*` (organizations, memberships, invitations, projects, milestones, updates, documents, approvals, invoices, payments, support). No redesign requirement touches them; `crm` consumes `ProjectInquiry` and must keep working when the contact form changes.

## 4. Relationship diagram (content models)

```mermaid
erDiagram
  PageContent ||--o{ PageSection : sections
  PageSection }o--o{ Product : "SectionProduct (ordered)"
  PageContent }o--|| MediaAsset : og_image
  PageSection }o--|| MediaAsset : image
  SiteSettings }o--|| MediaAsset : default_og_image
  Service }o--o{ Project : related_projects
  Service }o--|| MediaAsset : image
  Product }o--|| ProductCategory : category
  Product ||--o{ ProductScreenshot : screenshots
  Product ||--o{ ProductUpdate : updates
  Product }o--o{ Product : related_products
  Project }o--|| ProjectCategory : category
  Project ||--o{ ProjectImage : gallery
  Project ||--o| CaseStudy : case_study
  JobOpening ||--o{ JobApplication : applications
  ProjectInquiry ||--o| Lead : "crm (created on submit)"
  SEOSettings }o--|| MediaAsset : og_image/twitter_image
```

## 5. Unique constraints and indexes that affect implementation

| Constraint | Effect |
|---|---|
| `PageContent.key` unique + `PageKey` choices | Adding a page requires a new choice (migration) — avoided if existing 7 keys are reused |
| `PageSection (page, key)` unique | New sections are added by new keys; `seed_site` creates missing keys only |
| `SluggedMixin.slug` unique per model | Service slugs must be unique; existing slugs (e.g. `web-development`) should be kept or redirected |
| `SEOSettings.path` unique; slug-change signal moves records for products/projects/jobs/legal | Services are **not** in the signal map yet — must be added if service detail URLs exist |
| `RedirectRule.source_path` unique | One rule per path; query strings are not part of the key |
| `SectionProduct (section, product)` unique | — |
| `ProductScreenshot (product, media)`, `ProjectImage (project, media)` unique | Same image cannot appear twice in one gallery |

## 6. Data integrity findings (local database, Verified (data))

| # | Finding | Severity | Recommendation |
|---|---|---|---|
| D-1 | The two `Project` rows are titled **"pdf"** and **"vpn"**, slugs `pdf`/`vpn`, `kind=client`, `is_featured=1`, published — they duplicate product names and are not client projects | High (content truth) | Treat as test data; owner to confirm and unpublish/correct before launch (BD-08) |
| D-2 | Products **Tavqen VPlayer, ImageTool, VPN** are `published` with lifecycle `in_development`, empty `features`, no logo/cover/screenshots | Medium | Decide product line (BD-07); publish only with genuine content |
| D-3 | `SiteSettings.social_links` = one LinkedIn URL containing `tavqen_testing` | Medium | Replace with the real profile or remove (BD-11) |
| D-4 | 4 media assets are screenshots with generic filenames (one named like a person, "rahul k.png"); **none has alt text** | Medium (a11y, rights) | Review rights/consent; add alt text; replace with genuine assets |
| D-5 | Home `hero_title` = "We Build Technology That Moves You Forward." while `website/src/lib/fallback.ts` still has the seed text "Technology that moves ideas forward." | Low | Fallback copy will be rewritten during redesign anyway; keep fallback = CMS seed to avoid layout shift |
| D-6 | 0 `SEOSettings`, 0 `RedirectRule`, 0 robots versions, `SEOGlobalSettings.canonical_domain` empty, `organization_name` empty | Info | Nothing to migrate locally; production unknown. Canonical domain must be set before launch |
| D-7 | Job opening "UI/UX Developer" (`uiuxdev`, part-time, published) | Info | Owner to confirm it is real (BD-04) |
| D-8 | Both legal pages are drafts; legal nav items inactive | Info | Legal content required before launch (BD-12) |
| D-9 | 8 services exist (Web, Mobile, Custom Software, Game, UI/UX, Backend & API, Cloud, Digital Product); design has 5 different ones (adds AI; drops 4) | High (content) | BD-03 |
| D-10 | No duplicated keys/slugs found; all FKs consistent (foreign keys enforced) | — | — |

## 7. Safest way to extend without data loss

1. **Commit the current working tree** (including untracked migrations) before any Phase 3 migration, so new migrations have a stable parent (R2-01).
2. **Back up** with `python manage.py backup_db` (existing command) before migrating; the team already keeps dated backups.
3. **Additive-only migrations:** new nullable/blank-default fields, new models, new M2M tables. No column drops, renames or type changes. No data migrations that rewrite existing text.
4. **New section definitions via `seed_site`** (get-or-create by key, never overwrite) — do not hand-write data migrations that insert copy.
5. **Content entry by editors in the CMS**, after business verification — not by scripts copying design copy.
6. Keep `Service.deliverables`, `technologies`, `related_projects`; keep `Product.features` shape (only add an optional key).
7. Run `makemigrations --check` and the full test suites after each workstream.
8. Identify the authoritative database (production/staging vs this local dev DB) before any content reconciliation (BD-13).
