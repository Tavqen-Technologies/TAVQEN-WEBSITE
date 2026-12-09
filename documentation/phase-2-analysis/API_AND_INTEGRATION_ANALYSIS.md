# API and Integration Analysis

Source: `backend/config/api_urls.py`, `apps/*/views.py`, `apps/seo/urls.py`, `apps/crm/urls.py`, `apps/client_portal/urls.py`, `apps/proposals/urls.py`. All under `/api/v1/`. Default response shapes come from DRF serializers; errors use the project's error envelope (`apps/core/exceptions.py`). OpenAPI at `/api/schema/`.

---

## 1. Public endpoints (unauthenticated)

| Method & path | View | Returns / accepts | Used by (frontend) | Redesign use |
|---|---|---|---|---|
| GET `health/` | `cms.health` | status + DB check | ops | — |
| GET `site-settings/` | `cms.site_settings` | `SiteSettingsSerializer` (site name, tagline, description, contact/careers email, phone, address, social links, footer text/note, default SEO, default OG image, verification, accepting_projects) | Navbar, Footer, Contact, Seo fallback | Global settings (G-1, G-4); extend fields |
| GET `navigation/` | `cms.navigation` | `{header:[], footer:[], legal:[]}` active items | Navbar, Footer | Header/footer menus (G-2, G-4) |
| GET `pages/<key>/` | `cms.page_detail` | Page hero + SEO + `sections{key:{eyebrow,title,body,items,cta_label,cta_url,image}}`; Home adds `featured_products` (≤6, ordered), `featured_projects` (≤4), `services` (all published) | every listing page | All design pages; add new section keys / fields |
| GET `services/`, `services/<slug>/` | `PublicServiceViewSet` (published, slug lookup, search, no pagination) | `ServicePublicSerializer` | Home (via page), What We Build | Services list + **service detail (retrieve already works by slug)** |
| GET `products/`, `products/<slug>/` | `PublicProductViewSet` (filters `lifecycle`, `category__slug`, `is_featured`; search; paginated) | list / detail (screenshots, verified downloads, updates, related) | Products, Product detail | Products page/detail |
| GET `product-categories/` | | categories with counts | Products filters | Orbit category chips |
| GET `projects/`, `projects/<slug>/` | `PublicProjectViewSet` (filters `kind`, `progress`, `category__slug`, `is_featured`; search; paginated) | list / detail (gallery, case study) | Projects, Project detail | Our Work, Project detail |
| GET `project-categories/` | | categories with counts | Projects filters | Our Work filter dock |
| GET `team/` | | published team | About | (BD-14) |
| GET `careers/`, `careers/<slug>/` | `PublicCareerViewSet` (filters `employment_type`, `workplace`, `department`; search; no pagination) | list / detail | Careers, Job detail | Careers job board |
| GET `faqs/` | `PublicFAQViewSet` (filter `category`, no pagination) | `{id, question, answer, category}` | Contact | Home FAQ |
| GET `legal/`, `legal/<slug>/` | `PublicLegalViewSet` | published legal pages | Footer, Legal | Footer legal links |
| GET `seo/` | `cms.seo_lookup` | legacy live override for a path | — | — |
| GET `seo/resolve/?path=` | `seo.public_resolve` | full resolved metadata + JSON-LD + status | `Seo` component | All pages |
| POST `inquiries/` | `InquiryCreateView` | JSON: `inquiry_type, name, email, phone, company, project_type, description, budget_range, timeline, reference_url, preferred_contact, website (honeypot), source_context` → `{ok, reference}` | `InquiryForm` | Start a Project form |
| POST `applications/` | `ApplicationCreateView` | multipart: `opening (slug), position, name, email, phone, resume (file, required), portfolio_url, linkedin_url, cover_message, consent (required), website` → `{ok, reference}` | `ApplicationForm` | Careers quick-apply |
| `auth/csrf|login|logout|me|password/change|password/reset|password/reset/confirm/` | accounts | session auth | CMS, portal | — |
| `proposal-access/…` | proposals (token) | public proposal | `/proposal/:token` | Untouched |
| `client/…` | client portal (client auth) | | `/client/*` | Untouched |

Preview: retrieve endpoints and `pages/<key>/` honour `?preview=1` for staff sessions.

## 2. Admin endpoints (staff, `ResourcePermission`)

| Path prefix | Resource | Notes |
|---|---|---|
| `admin/dashboard/` | — | counts, recent activity |
| `admin/settings/` | site_settings | GET/PATCH singleton |
| `admin/pages/`, `admin/page-sections/` | pages | sections filter `page__key`; `product_ids` for featured products |
| `admin/services/` | services | CRUD + publish/unpublish/archive |
| `admin/products/`, `admin/product-categories/`, `admin/product-updates/` | products, product_categories | screenshots via `screenshots` write field |
| `admin/projects/`, `admin/project-categories/`, `admin/case-studies/` | projects, project_categories | gallery write field |
| `admin/team/` | team | |
| `admin/careers/`, `admin/applications/` (+ `{id}/resume/`) | careers, applications | |
| `admin/inquiries/` | inquiries | view/edit status & notes/delete |
| `admin/faqs/`, `admin/legal/`, `admin/navigation/`, `admin/media/` | faqs, legal, navigation, media | |
| `admin/seo/` (legacy overrides) and `admin/seo/*` (workspace) | seo | see `SEO_ENGINE_ANALYSIS.md` |
| `admin/audit-log/`, `admin/users/` | audit_log, users | |
| `admin/crm/…`, `admin/proposals/…`, `admin/clients/…` | sales / clients | untouched |

## 3. Form integration — current vs design

### 3.1 Project inquiry (design "Start a Project" → existing `POST /inquiries/`)

| Design field (Phase 1) | Existing field | Fit | Action |
|---|---|---|---|
| Your Name * | `name` (min 2) | ✅ | — |
| Work Email * | `email` | ✅ | — |
| Phone / WhatsApp (optional) | `phone` (digits + `+-(). `) | ✅ | — |
| Company / Project | `company` | ✅ | — |
| Estimated Budget (INR) * select | `budget_range` (free text ≤60) | ✅ (values are labels) | Budget options are content (BD-09); preselection removed (Phase 1 U7) |
| Interested Services (multi-select chips) | `project_type` (single choice, **required** for project inquiries; no `ai`) | ⚠ | BD-09: (a) single select mapped to `project_type` + add `ai` choice; or (b) add `services` JSON list and derive `project_type` from first selection |
| Project Overview & Goals | `description` (min 20, max 5000) | ✅ | Show min-length hint (design has none) |
| (none) | `inquiry_type` | ✅ | Send `project`; optional general/collaboration toggle is a BD |
| (none) | `preferred_contact` | ✅ | Default `email` |
| (none) | `website` honeypot | ✅ | Must be rendered hidden |
| Success "Inquiry Received!" + "senior engineering director… 24 business hours" | `{ok, reference}` | ⚠ claim | Use verified copy (BD-02/BD-16); show reference |
| "Mutual NDA protected · Zero spam" | — | ⚠ claim | Only if NDA practice confirmed |

Downstream (unchanged): CRM lead creation (`create_lead_for_new_inquiry`, `source_context` hint), team e-mail to `NOTIFY_EMAILS` or `SiteSettings.contact_email`, acknowledgement e-mail to the sender, Nginx and DRF throttling. **No new destination or notification system is introduced.**

### 3.2 Job application (design "Quick Apply" → existing `POST /applications/`)

| Design field | Existing | Fit | Action |
|---|---|---|---|
| Full Name * | `name` | ✅ | |
| Email Address * | `email` | ✅ | |
| GitHub / Portfolio / LinkedIn URL | `portfolio_url` / `linkedin_url` (LinkedIn validated) | ✅ | Map to `portfolio_url` |
| Experience Level (select) | — | ❌ | Fold into `cover_message` or add optional field (BD-10) |
| "What have you built…" textarea | `cover_message` (min 20) | ✅ | Show min length |
| (none) | `resume` **required** file | ❌ | BD-10: add upload to design form (recommended) or make optional (backend change) |
| (none) | `consent` **required** | ❌ | Add consent checkbox (required by backend, needed for privacy) |
| Role context | `opening` slug | ✅ | From selected role; "Pitch Yourself" → no opening (`position = "General application"`) — fixes Phase 1 I-78n |
| "Or email resume directly to …" | `SiteSettings.careers_email` | ✅ | Bind to settings |
| Success "…respond within 48 hours" | `{ok, reference}` | ⚠ claim | BD-16 |

## 4. External integrations

| Integration | Status | Notes |
|---|---|---|
| SMTP e-mail | Configurable (env) | Console backend in development |
| Google Search Console | Verification meta + CSV import | No API calls |
| Bing | Verification meta | |
| Google Analytics 4 | Optional gtag injection (validated ID, indexable pages only) | Off unless configured |
| WhatsApp / tel / mailto | **Not present** in original UI except mailto/tel in footer | Design adds `wa.me` and tel buttons → need `SiteSettings` WhatsApp number (GAP) |
| Social profiles | `SiteSettings.social_links` | Local value is a test URL (D-3) |
| Booking/scheduling | **Does not exist** | Design implies one ("Book 15-Min Call", "Live Scheduling"); only scrolls to call card → BD-17 |
| Maps, chat widgets, CDN fonts | None | — |
| App stores | `Product.download_links` (verified-only) | Design has no store badges; existing feature can show them when real |

## 5. API changes required by the redesign (summary)

| Change | Kind |
|---|---|
| Serializers expose new fields (service detail, product stats, project short title/impact/stats/accent, job code/experience/compensation/tech stack, section highlight/media, site settings additions) | Additive response fields (backward compatible) |
| `pages/home/` may need featured-service ordering or limit (design shows 2) | Additive (frontend can slice) |
| Service detail payload: `related_services` | Additive |
| `inquiries/` accepts `services` list and/or `ai` project type (BD-09) | Additive |
| `applications/` unchanged if design form adds résumé + consent | None |
| `seo/resolve/` unchanged; engine learns service paths | Engine code |
| Testimonials endpoint (only if BD-02 = genuine) | New |

No endpoint is removed or renamed.
