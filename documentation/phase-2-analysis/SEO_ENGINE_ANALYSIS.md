# SEO Engine Analysis

The original website's SEO engine is the **source of truth for SEO**. The design repository has no SEO implementation (Phase 1 R-10). Nothing in this blueprint replaces the engine; it is extended where the new page structure requires it.

All facts **Verified (source)**: `backend/apps/seo/` (untracked in Git — see R2-01), `backend/apps/cms/models.py: SEOSettings`, `backend/config/seo_views.py`, `website/src/components/layout/Seo.tsx`, `website/src/admin/seo/*`. The 139 KB `docs/SEO_ENGINE_USER_MANUAL.md` was not read in full; the engine source was analysed instead.

---

## 1. Components

| Module | Responsibility |
|---|---|
| `apps/seo/engine.py` | **Single source of truth**: `build_inventory` (every public URL from real records), `entry_for_path`, `effective_meta` (metadata + source of each value), `structured_data` (generated + validated custom JSON-LD), `sitemap_entries` (included/excluded with reasons), `link_graph` (internal links from structured CMS fields), `related_suggestions` |
| `apps/seo/views.py` | `resolve_public` + `GET /api/v1/seo/resolve/`; staff workspace APIs (overview, page SEO list/detail/preview/save/transition/assign, history, audit runs, issues, redirects incl. check/flatten, sitemap, robots incl. validate/restore, structured data, image SEO, settings, bulk export/preview/apply, performance import) |
| `apps/seo/views_work.py` | SEO tasks (+comments), internal links view, reports (+export) |
| `apps/seo/audit.py` | Data-driven audit (`run_checks`) with 30 check codes; persists `SEOIssue`, `SEOAuditRun` |
| `apps/seo/insights.py` | Overview insights |
| `apps/seo/redirects.py` | Redirect validation (loops, chains, reserved paths, unsafe hosts) and `RedirectMiddleware` |
| `apps/seo/robots.py` | Safe default robots.txt, validation, served text |
| `apps/seo/signals.py` | Moves Page-SEO records when product/project/job/legal slugs change; invalidates redirect cache |
| `apps/seo/permissions.py` | `SeoRead` etc. on top of `seo.*` resource permissions |
| `config/seo_views.py` | `robots_txt`, `sitemap_xml`, `spa_index` (server-rendered head tags) |
| `cms.SEOSettings` | Per-path SEO working copy + published `live` snapshot + workflow |
| `seo.SEOGlobalSettings` | Canonical domain, title template, default robots directives, site-wide noindex switch, Organization data, Twitter handle, Bing verification, GA4 ID, sitemap type toggles, allowed redirect hosts |
| `website/src/components/layout/Seo.tsx` | Client-side tags for in-app navigation from the same resolve API |
| `website/src/admin/seo/*` | 13 CMS screens |

## 2. Inventory — which URLs the engine knows

`engine.ROUTE_PAGE_KEYS` (hard-coded):

| Path | Page key |
|---|---|
| `/` | home |
| `/what-we-build` | what-we-build |
| `/products` | products |
| `/projects` | projects |
| `/about` | about |
| `/careers` | careers |
| `/contact` | contact |

Detail patterns (`entry_for_path` regex `^/(products|projects|careers|legal)/([\w-]+)$`): `/products/<slug>`, `/projects/<slug>`, `/careers/<slug>`, `/legal/<slug>`. Any other `SEOSettings.path` is listed as kind `custom` (never in the sitemap).

**Not in the inventory:** services (no service detail route exists), any design route (`/company`, `/services`, `/service`, `/product`, `/our-work`, `/start-a-project`, `/work`, `/home`).

## 3. Metadata resolution (`effective_meta`)

| Value | Precedence |
|---|---|
| Title | Page-SEO `live.title` → record default (`seo_title` field → name/title; Home has no title fallback) → site default title → site name; then `SEOGlobalSettings.title_template` (`{title} \| {site_name}`) unless the title already contains the site name |
| Description | `live.description` → record (`seo_description` → summary/tagline/hero subtitle) → site default description → site description → tagline |
| Canonical | `live.canonical_url` → automatic `{canonical_domain or SITE_URL}{path}` |
| OG image | `live.og_image_id` → content image (page `og_image`, product cover/logo, project cover) → site default OG image → built-in `/brand/tavqen-og.png` |
| Robots | `noindex` if private path, unknown path, unpublished content, Page-SEO noindex, or site-wide discourage switch; `nofollow` if set, private or unknown; `max-snippet/max-image-preview/max-video-preview` from Page SEO or global defaults |
| OG type | Page SEO → `article` for product/project/job, else `website` |
| Twitter | card (`summary_large_image` when an image exists), title/description/image falling back to OG; `twitter:site` from global settings |
| Verification | Google token from `SiteSettings`, Bing from `SEOGlobalSettings` (server HTML only) |
| Analytics | GA4 script only for a validated `G-…` ID and indexable pages (server HTML only) |

Only the **published `live` snapshot** of a Page-SEO record is ever used publicly; drafts and items awaiting review never reach crawlers.

## 4. How SEO reaches the final HTML (verified)

1. Nginx sends every non-asset path to Django (`@spa`).
2. `RedirectMiddleware` (before sessions) answers redirect/410 rules.
3. `spa_index` → `resolve_public(path)` → `head_tags(meta)` → replaces `<!--seo:start-->…<!--seo:end-->` in `website/dist/index.html`; all tags carry `data-seo="server"`.
4. **HTTP status:** `resolve_public` returns `status: 404` when the path is not a known entry (and not a private prefix) or is unpublished; `spa_index` responds with that status. **Consequence: any new public route that the engine does not know will be served with HTTP 404 and `noindex, nofollow`, even though React renders a page.** New routes must be registered in `engine.py` (`ROUTE_PAGE_KEYS` and/or `entry_for_path`).
5. React's `Seo` component then fetches `/api/v1/seo/resolve/?path=` on navigation, renders the same tags through React 19 head hoisting and removes the server copies (no duplicates). While the request is in flight it renders nothing if server tags are present.
6. JSON-LD is serialised with `<`, `>`, `&` escaped.

Pages render `<Seo title=… description=…/>` props only as a fallback; the resolve response wins.

## 5. Structured data (`auto_schema`)

| Entry | Generated blocks |
|---|---|
| Home `/` | `Organization` (name, url, logo, legalName, description, `sameAs` from https social links, optional `ContactPoint` with email) + `WebSite` |
| Other pages | `WebPage`/`AboutPage`/`ContactPage`/`CollectionPage` by key |
| Product | `SoftwareApplication` (name, url, publisher, description, operatingSystem, applicationCategory, softwareVersion, image) + `BreadcrumbList` |
| Project | `WebPage` + `BreadcrumbList` |
| Job | `JobPosting` (title, description, employmentType, hiringOrganization, datePosted, validThrough, TELECOMMUTE or jobLocation, occupationalCategory) + `BreadcrumbList` |
| Legal | `WebPage` + `BreadcrumbList` |

Rules: nothing invented (no ratings, reviews, prices, availability, addresses). Custom JSON-LD per path (validated) replaces generated blocks of the same `@type`. Warnings for incomplete JobPosting, missing offers on SoftwareApplication (expected), and custom reviews/ratings.

**Not generated today:** `FAQPage`, `Service`, `LocalBusiness`, `Review`. The design adds an FAQ section on Home (FAQPage eligible) and service detail pages (Service eligible) — see `SEO_PRESERVATION_PLAN.md §6`.

## 6. Sitemap and robots

- `/sitemap.xml`: all public inventory entries except: custom paths, unpublished, disabled types (`sitemap_include_products/projects/jobs/legal`), redirected sources, Page-SEO noindex, site-wide noindex, canonical pointing elsewhere. `lastmod` = record `updated_at`. Cached 15 minutes.
- `/robots.txt`: active `RobotsTxtVersion` or a safe default disallowing `/admin/`, `/api/`, `/django-admin/`, `/client/`, `/proposal/`, always with the sitemap line. Every saved version is kept (history/restore). Validation warns when render resources (`/assets/`, `/media/`, `/brand/`) are blocked or public pages are disallowed.

## 7. Redirects

- `seo.RedirectRule`: unique `source_path`, `destination` (internal path or allowed https host), 301/302/410, active flag, note, hit count, last hit.
- Validation: source must be a path, not reserved (`/api`, `/admin`, `/django-admin`, `/static/`, `/media/`, `/assets/`, `/client`, `/robots.txt`, `/sitemap.xml`, `/favicon.svg`), not `/`; detects self-redirects, loops, chains (with "flatten chains" action), destinations that are not published pages, sources that currently show live content.
- Middleware: GET/HEAD only; matches the **normalised path only** (query string and trailing slash ignored); appends the incoming query string to internal destinations; 410 renders the SPA "removed" page with `noindex`.
- **Limitation relevant to the design:** a rule cannot distinguish `/service?id=ai-solutions` from `/service?id=web` — both match source `/service`. Query-string redirects would need code. Because the design's `?id=` URLs were never public, this is low-risk (see `SEO_PRESERVATION_PLAN.md §4`).

## 8. Page-SEO workflow and CMS

| Capability | Status |
|---|---|
| Page-by-page SEO (title, description, canonical, OG/Twitter, robots directives, focus/secondary keywords, notes, custom JSON-LD, social previews) | EXISTS AND WORKS (`SeoPageEditor`) |
| Workflow Draft → Needs review → Approved → Published, with assignee, submitted/approved/published by/at; high-impact change confirmation | EXISTS AND WORKS |
| SEO history (audit log of SEO resources) | EXISTS AND WORKS (`HistoryView`) |
| Bulk editing (CSV export, preview, apply; columns `path, seo_title, meta_description, canonical_url, focus_keyword, secondary_keywords, og_title, og_description, noindex, nofollow, notes`) | EXISTS AND WORKS |
| Content audit (30 checks: `noindex_published, site_noindex, canonical_invalid, canonical_target_missing, missing_description, duplicate_title, duplicate_description, missing_alt, broken_internal_link, link_to_redirect, redirect_loop, redirect_chain, redirect_to_missing, missing_social_image, missing_h1, empty_heading, missing_seo_title, title_short, title_long, description_short, description_long, orphan_page, unclear_slug, job_expired, schema_warning, canonical_elsewhere, missing_focus_keyword` …) with issue status/assignment/ignore | EXISTS AND WORKS |
| SEO tasks with comments | EXISTS AND WORKS |
| Redirect manager (check, flatten) | EXISTS AND WORKS |
| Sitemap & robots manager (versions, validate, restore) | EXISTS AND WORKS |
| Structured data viewer | EXISTS AND WORKS |
| Image SEO (alt text across usages) | EXISTS AND WORKS |
| Internal linking (graph from nav, CTAs, featured items, related records, listings) | EXISTS AND WORKS |
| Search performance (Search Console CSV import) | EXISTS AND WORKS |
| Reports (+ export) | EXISTS AND WORKS |
| Global SEO settings | EXISTS AND WORKS |
| Legacy path override API (`/api/v1/admin/seo/`, publishes immediately) | EXISTS (kept for compatibility) |
| Automation (auto-generation of copy) | DOES NOT EXIST by design (only suggestions; nothing auto-inserted) |

Audit and link graph read **CMS data**, not rendered HTML: e.g. `missing_h1` uses `PageContent.hero_title` (pages) or the record title. The redesigned pages must therefore render `hero_title` (with any highlight phrase) as the page `<h1>` so audit results stay truthful.

## 9. Existing SEO data (local DB, Verified (data))

| Item | Value |
|---|---|
| `cms_seosettings` | 0 rows |
| `seo_redirectrule` | 0 rows |
| `seo_robotstxtversion` | 0 rows (default robots served) |
| `seo_seoglobalsettings` | 1 row: `canonical_domain` empty (falls back to `SITE_URL`), template `{title} \| {site_name}`, indexing allowed, organization name empty, contact point off, sitemap includes products |
| `seo_seoissue`, `seo_seotask`, `seo_seoauditrun` | 0 |
| Record-level SEO fields | Seed populated `seo_title`/`seo_description` for Home and `seo_description` for other pages; not measured per record |

Production SEO data: **Unknown** (no production DB available; site reported not deployed).

## 10. What must be adjusted for the new page structure

| # | Adjustment | Why | Files |
|---|---|---|---|
| S-1 | Register **service detail** route (`/what-we-build/<slug>` under BD-01 option A, or `/services/<slug>` under option B): `_service_entry`, add to `build_inventory`, `entry_for_path`, `DETAIL_PREFIXES`, `KIND_LABELS`, breadcrumbs parent, sitemap type map, `related_suggestions`, link graph (related services) | Otherwise HTTP 404 + noindex | `apps/seo/engine.py`, `apps/seo/audit.py` (kind handling), `apps/seo/views.py` (inventory consumers), `apps/seo/signals.py` (add `Service` to `PREFIXES`) |
| S-2 | If BD-01 option B: change `ROUTE_PAGE_KEYS` paths and `PAGE_KEY_ROUTES`; add redirects old→new | Canonicals/sitemap follow paths | `engine.py`, `seo_views.py` (alias constant), CMS `PagesEditor.tsx` `ROUTES`, tests |
| S-3 | Include highlight phrase in `Entry.h1` | Truthful `missing_h1`/`empty_heading` | `engine.py` `_page_entry` |
| S-4 | Optional `FAQPage` on the page that renders the FAQ list (Home in the design) from published FAQs | Rich-result eligibility; content is genuine | `engine.py auto_schema` |
| S-5 | Optional `Service` schema for service detail | Accurate typing | `engine.py` |
| S-6 | Optional `sitemap_include_services` setting | Parity with other types | `seo/models.py` (+migration), settings view/screen |
| S-7 | Images: new design media fields (section media, service image) added to `Entry.images` and `_media_usage` | Image SEO / missing-alt checks cover new images | `engine.py`, `views.py _media_usage` |
| S-8 | Seed redirect rules for design aliases that may be typed or shared (`/company`, `/services`, `/our-work`, `/work`, `/start-a-project`, `/home`, `/service`, `/product`) — via the Redirect manager (data, no code) | Avoid 404s for design-era links | CMS data |

No change is required to `effective_meta`, title templates, robots, redirects middleware, workflow, bulk, audit storage or the `Seo` React component.
