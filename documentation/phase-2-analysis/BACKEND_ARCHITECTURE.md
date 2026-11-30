# Backend Architecture (Django)

All facts **Verified (source)** unless marked otherwise.

---

## 1. Django project

| Item | Value |
|---|---|
| Project package | `backend/config/` |
| URL root | `config/urls.py` |
| API root | `config/api_urls.py` mounted at `/api/v1/` |
| SEO surfaces | `config/seo_views.py` (`robots_txt`, `sitemap_xml`, `spa_index`) |
| Settings | `config/settings.py` (environment-driven, see `ORIGINAL_REPOSITORY_ANALYSIS.md §4.2`) |
| Auth model | `accounts.User` (email login, `role`, `extra_permissions`) |
| Database | SQLite (WAL); PostgreSQL path documented in `DATABASE.md` |
| API schema | drf-spectacular at `/api/schema/`, Swagger `/api/docs/`, ReDoc `/api/redoc/` |

### 1.1 Top-level URL configuration (`config/urls.py`)

| Pattern | Target |
|---|---|
| `api/v1/` | `config.api_urls` |
| `api/schema/`, `api/docs/`, `api/redoc/` | OpenAPI |
| `django-admin/` | Django admin (super admins only — `User.save()` sets `is_staff` only for `SUPER_ADMIN`) |
| `robots.txt` | `seo_views.robots_txt` (cached 15 min) |
| `sitemap.xml` | `seo_views.sitemap_xml` (cached 15 min) |
| `media/<path>` | Only when `DEBUG` |
| `^(?!api/|static/|media/|django-admin/).*$` | `seo_views.spa_index` — the React app with server-rendered SEO tags; returns **404 status** for unknown/unpublished paths |

## 2. Applications

| App | Purpose | Public website relevance | CMS relevance | Redesign relevance |
|---|---|---|---|---|
| `core` | Abstract models (`TimeStampedModel`, `PublishableModel`, `SluggedMixin`, `SeoFieldsMixin`), `CmsModelViewSet`, `PublicReadOnlyViewSet`, permission service (`access.py`), validators, throttles, `backup_db` command, test suite | High | High | Reuse all base classes |
| `accounts` | `User`, roles, auth API (CSRF, login, logout, me, password change/reset), `create_admin` | Low | High | Untouched |
| `audit` | `AuditLog` + `record()` helper | None | High | Untouched (new resources automatically audited by `CmsModelViewSet`) |
| `media_library` | `MediaAsset` (validated image, alt text, decorative flag, WebP processing) | High (all images) | High | Reuse |
| `cms` | `SiteSettings`, `NavigationItem`, `PageContent`, `PageSection`, `SectionProduct`, `FAQ`, `LegalPage`, `SEOSettings`; dashboard; `seed_site` | **Very high** | **Very high** | Extend |
| `services` | `Service` | High | High | Extend (service detail pages) |
| `products` | `ProductCategory`, `Product`, `ProductScreenshot`, `ProductUpdate` | High | High | Extend lightly |
| `projects` | `ProjectCategory`, `Project`, `ProjectImage`, `CaseStudy` | High | High | Extend lightly |
| `team` | `TeamMember` | Medium (About page) | High | Not used by the new design (keep) |
| `careers` | `JobOpening`, `JobApplication` (private résumé storage) | High | High | Extend lightly |
| `inquiries` | `ProjectInquiry` | High (contact form) | High | Reuse; small field decisions |
| `seo` | `SEOGlobalSettings`, `RedirectRule`, `RobotsTxtVersion`, `SEOAuditRun`, `SEOIssue`, `SearchPerformanceImport/Row`, `SEOTask`, `SEOTaskComment`; engine, audit, insights, redirects middleware, robots, signals | **Very high** | High | Extend (new route kinds); never replace |
| `crm` | Leads created from inquiries, activities, follow-ups, assignment | None (staff) | High | Untouched |
| `proposals` | Proposals, templates, PDF, token links | `/proposal/:token` (noindex) | High | Untouched |
| `client_portal` | Organizations, client users, projects, invoices, support, documents | `/client/*` (noindex) | High | Untouched |

## 3. Base classes and request flow

### 3.1 `CmsModelViewSet` (`apps/core/viewsets.py`)
- Permission: `ResourcePermission` with `permission_resource` (e.g. `"services"`) mapped to `view/create/edit/delete/publish` by `apps.core.access`.
- `perform_create` / `perform_update`: sets `created_by`/`updated_by` when fields exist, computes a diff, saves and writes an `AuditLog` entry **inside a transaction**.
- Publication guard: users without `<resource>.publish` cannot set status to Published/Archived nor edit already-published records.
- Actions: `POST …/{id}/publish/`, `unpublish/`, `archive/`.

### 3.2 `PublicReadOnlyViewSet`
- Lookup by `slug`; only `status=published`; `?preview=1` returns drafts to signed-in staff (`is_cms_user`).

### 3.3 Permission service (`apps/core/access.py`)
- `RESOURCES` registry: website content (`pages`, `services`, `team`, `faqs`, `legal`, `navigation`, `media`), products (`products`, `product_categories`), portfolio (`projects`, `project_categories`), inbox/careers (`inquiries`, `careers`, `applications`), sales, client portal, `seo`, system (`site_settings`, `audit_log`, `users`).
- Roles: `SUPER_ADMIN`, `ADMIN` (full), `EDITOR` (drafts only), `SEO_TEAM`, `SALES_TEAM`, `CONTENT_TEAM`, `SUPPORT_TEAM` (role defaults + individual grants), `CLIENT` (portal only, never staff).
- **Implication:** any new CMS collection (e.g. testimonials) must be registered as a resource here and in `website/src/admin/access.ts` so that permissions, the dashboard and the staff-permissions screen recognise it.

### 3.4 Request flow for a public page

```mermaid
sequenceDiagram
  participant V as Visitor
  participant NG as Nginx
  participant DJ as Django
  participant RM as RedirectMiddleware
  participant SV as spa_index
  participant EN as seo.engine
  participant DB as SQLite
  V->>NG: GET /products/tavqen-pdf
  NG->>DJ: @spa proxy
  DJ->>RM: normalize(path)
  RM->>DB: cached active RedirectRule map (60 s)
  alt rule matches
    RM-->>V: 301/302 (query string preserved) or 410 page
  else no rule
    RM->>SV: continue
    SV->>EN: resolve_public(path)
    EN->>DB: entry_for_path + SEOSettings.live + SiteSettings + SEOGlobalSettings
    EN-->>SV: title, description, canonical, robots, OG, Twitter, JSON-LD, status
    SV-->>V: index.html with tags (200 or 404)
  end
  V->>DJ: GET /api/v1/products/tavqen-pdf/ (React)
  V->>DJ: GET /api/v1/seo/resolve/?path=/products/tavqen-pdf (React Seo)
```

## 4. Content publishing

- `PublishableModel` (`status` draft/published/archived, `published_at` auto-set on first publish, `display_order`, `created_by`, `updated_by`) is used by `PageContent`, `FAQ`, `LegalPage`, `Service`, `Product`, `ProductUpdate`, `Project`, `CaseStudy`, `TeamMember`, `JobOpening`.
- Not publishable: `PageSection` (has `is_visible`; edits to sections of non-draft pages require `pages.publish`), `NavigationItem` (`is_active`), categories, `SiteSettings`, `MediaAsset`.
- Page SEO (`cms.SEOSettings`) has its own workflow: Draft → Needs review → Approved → Published with a frozen `live` snapshot.

## 5. File uploads and media

- `MediaAsset.file` (`ImageField`) uploaded to `media/library/YYYY/MM/<uuid>.<ext>`; width/height captured; `apps/media_library/processing.py` validates and optimises (WebP) — size limit `MEDIA_MAX_IMAGE_BYTES`.
- Résumés: `JobApplication.resume` uses `PrivateStorage` (`PRIVATE_MEDIA_ROOT/resumes/<uuid>`), downloadable only via `GET /api/v1/admin/applications/{id}/resume/` with `applications.view`. Allowed types PDF/DOC/DOCX with signature check; size `RESUME_MAX_BYTES`.
- Galleries use through-models (`ProductScreenshot`, `ProjectImage`) with `caption` and `display_order`, synchronised by `apps.core.serializers.sync_gallery`.

## 6. Validation

- JSON list fields validated by `apps/core/validators.py`: `validate_string_list`, `validate_link_list` (http/https/mailto), `validate_feature_list` (each entry needs a `title`; extra keys are **allowed**).
- `PageSectionAdminSerializer.validate_items` only requires a list of dicts — **extra keys in `items` are accepted and returned publicly unchanged**. This is the cheapest extension point for design collections (see `CMS_GAP_ANALYSIS.md`).
- `ModelCleanMixin` runs model `full_clean` in serializers.
- Navigation URLs must start with `/`, `http(s)://` or `mailto:`.

## 7. Submissions and integrations

| Flow | Endpoint | Behaviour |
|---|---|---|
| Inquiry | `POST /api/v1/inquiries/` | `InquiryCreateSerializer`; honeypot `website`; `SubmissionThrottle`; `project_type` required when `inquiry_type=project`; stored as `ProjectInquiry` with IP/UA; `crm.services.create_lead_for_new_inquiry` (savepoint, never raises); `transaction.on_commit` → `_notify_inquiry` e-mails team (`NOTIFY_EMAILS` or `SiteSettings.contact_email`) and an acknowledgement to the sender via `core.utils.notify`; returns `{"ok": true, "reference": "INQ-00001"}` |
| Application | `POST /api/v1/applications/` (multipart) | `JobApplicationCreateSerializer`; **résumé required**, **consent required**, optional opening slug, position defaults to "General application"; private storage; e-mail team (`NOTIFY_EMAILS` or `careers_email`/`contact_email`) + acknowledgement; returns `APP-00001` |
| E-mail | `core.utils.notify` | Console backend unless SMTP configured |
| CRM | `crm` app, `sync_inquiry_leads`, `send_followup_reminders` commands; systemd timer | Staff-only |

## 8. Management commands

| Command | App | Effect (not run in Phase 2) |
|---|---|---|
| `seed_site` | cms | Idempotent structural seed: creates missing pages/sections by key; seeds navigation/services/FAQs/categories/product drafts/legal drafts **only if those tables are empty**; never overwrites |
| `create_admin` | accounts | Creates a staff user |
| `backup_db` | core | SQLite online backup |
| `sync_inquiry_leads`, `send_followup_reminders` | crm | CRM maintenance |
| `client_portal_reminders`, `expire_proposals` | client_portal, proposals | Reminders / expiry |

`seed_site`'s "create missing sections by key only" behaviour makes it the natural, safe vehicle for adding new design section *definitions* without touching existing content (see `IMPLEMENTATION_BLUEPRINT.md WS-3`).

## 9. Backend capabilities reusable for the redesign

1. Publication workflow + preview for every content type.
2. Page + keyed sections model with free-form `items` JSON and per-section image and CTA.
3. Ordered featured-product picker (`SectionProduct`) — a pattern that can be generalised to services/projects if needed.
4. Services, products (with screenshots, related products, lifecycle, verified downloads), projects (with gallery, case study, category, featured flag), FAQs (with category), job openings, legal pages.
5. Real form backends with spam protection, CRM hand-off and e-mail notifications.
6. SEO engine with server-rendered tags, sitemap, robots, redirects, structured data, audit and workflow.

## 10. Backend changes the redesign genuinely needs (summary)

Detailed in `CMS_GAP_ANALYSIS.md` and `IMPLEMENTATION_BLUEPRINT.md`.

| Change | Type | Migration |
|---|---|---|
| Service detail fields (tagline, badge, overview/challenge/solution, timeline, engagement model, metrics, process, feature bullets, short title, visual type, related services) | Additive fields on `Service` | Yes (additive, blank defaults) |
| Service detail route in SEO engine (inventory, `entry_for_path`, signals, sitemap, breadcrumbs, optional `Service` schema) | Code | No (unless a sitemap toggle field is added) |
| `PageSection.highlight` (gradient phrase) and optional section media list | Additive | Yes |
| Product `stats`; Project `short_title`, `impact`, `stats`, `accent_color`; JobOpening `code`, `experience`, `compensation`, `tech_stack` | Additive | Yes |
| `SiteSettings` WhatsApp, office hours, availability text (+ founded year/legal name only if confirmed) | Additive | Yes |
| `NavigationItem.badge` (footer chips) — optional | Additive | Yes |
| Testimonials — **only if business confirms genuine testimonials** | New model + resource | Yes |
| Inquiry: AI project type and/or multi-service list — depends on BD-09 | Choice/field | Possibly |
