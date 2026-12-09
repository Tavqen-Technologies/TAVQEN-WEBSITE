# SEO Preservation Plan

Goal: the redesigned website keeps the existing SEO engine as the single source of truth, keeps every existing SEO record and URL working, and extends the engine only where the new page structure requires it. **Nothing is implemented in Phase 2.**

References: `SEO_ENGINE_ANALYSIS.md` (S-1…S-8), `DESIGN_TO_PAGE_MAPPING.md` (BD-01 options).

---

## 1. Preserving existing SEO records

| Asset | Preservation rule |
|---|---|
| `cms.SEOSettings` (per-path working copy + `live` snapshot + workflow) | No schema change. Paths stay identical under BD-01 Option A, so every record continues to apply. Under Option B, **move** records to the new path (same mechanism as `seo/signals.py` slug moves) and add 301s from the old paths — never delete records |
| Record SEO fields (`seo_title`, `seo_description` on pages, services, products, projects, jobs, legal) | Untouched; new design components must not overwrite them |
| `seo.RedirectRule`, `RobotsTxtVersion`, `SEOIssue`, `SEOTask`, performance imports, global settings | Untouched |
| Audit history (`AuditLog` SEO resources) | Untouched |
| Local reality | 0 Page-SEO records and 0 redirects locally (Verified (data)). **Production data is unknown** — the plan must be re-validated against the authoritative database before launch (BD-13) |

Pre-launch safeguard: export Page SEO via **SEO → Bulk import & export** (existing CSV export) before and after deployment and diff the files.

## 2. How the new frontend consumes SEO data

No change to the mechanism:
1. Each redesigned page renders the existing `<Seo title description image type />` component (props are fallbacks).
2. `Seo` queries `/api/v1/seo/resolve/?path=<pathname>` and renders title, description, canonical, robots, OG, Twitter and JSON-LD; removes the server copies.
3. Private screens (`/admin`, `/client`, proposal, 404) keep `noindex`.

New page components (service detail) must render `<Seo>` the same way. The design's static `<title>` and absence of meta tags are discarded.

## 3. How metadata renders in HTML

Unchanged: `config/seo_views.py: spa_index` injects server tags between `<!--seo:start-->` and `<!--seo:end-->` in `website/dist/index.html`. **The redesign must keep these markers in `website/index.html`** (and therefore in the built file). Acceptance test: `curl -s https://<host>/products/tavqen-pdf | grep 'data-seo="server"'` shows title, description, canonical, robots, OG, Twitter and JSON-LD.

Heading rule (for audit truth): each page's visible `<h1>` = `hero_title` (+ `hero_highlight`); service/product/project/job detail `<h1>` = record title/name. Exactly one `<h1>` per page (Phase 1 found Careers without H1 and nested `<main>` — both prevented by using the original `PublicLayout`).

## 4. URLs, canonicals and redirects

### 4.1 Canonical URLs
- Automatic canonical = `{SEOGlobalSettings.canonical_domain or SITE_URL}{path}`; `canonical_domain` is **empty locally** and must be set to the production origin before launch.
- Internal links in redesigned components must point to canonical paths (never to aliases or `?id=` URLs), so the internal-link audit reports no `link_to_redirect` findings.

### 4.2 Option A (recommended) — preserve paths

| Path | Status |
|---|---|
| `/`, `/what-we-build`, `/products`, `/products/<slug>`, `/projects`, `/projects/<slug>`, `/about`, `/careers`, `/careers/<slug>`, `/contact`, `/legal/<slug>` | **Unchanged canonicals** |
| `/what-we-build/<service-slug>` | **New** canonical (engine registration S-1) |

Redirect rules to create in **SEO → Redirect manager** (data only; validated by the existing loop/chain checks):

| Source | Destination | Type | Reason |
|---|---|---|---|
| `/home` | `/` | 301 | Design pushed `/home` |
| `/company` | `/about` | 301 | Design URL |
| `/services` | `/what-we-build` | 301 | Design URL |
| `/service` | `/what-we-build` | 301 | Design query URL (query string cannot be differentiated; acceptable because never public) |
| `/product` | `/products` | 301 | Design query URL |
| `/our-work`, `/work` | `/projects` | 301 | Design URLs |
| `/career` | `/careers` | 301 | Design alias |
| `/start-a-project`, `/project` | `/contact` | 301 | Design URLs |
| `/service/<design-id>` (optional, per service) | `/what-we-build/<slug>` | 301 | Only if design links circulated |

`/home` etc. are not reserved paths; `/` cannot be a source (validator rule) — fine.

### 4.3 Option B — adopt design names (if the owner chooses)
- Change `engine.ROUTE_PAGE_KEYS` (`/company`→about, `/services`→what-we-build, `/our-work`→projects, `/start-a-project`→contact), `App.tsx` routes, `PagesEditor.tsx ROUTES`, `lib/fallback.ts`, Navbar/Footer defaults, `seed_site` navigation defaults (affects only empty tables), tests.
- Move any `SEOSettings` rows from old to new paths (data migration or admin action — must preserve `live` snapshots).
- 301s from `/about`, `/what-we-build`, `/projects`, `/contact` to the new paths; service detail at `/services/<slug>`.
- Risk: more code paths change; acceptable only because the site is reportedly not yet deployed (verify, BD-13).

### 4.4 Slug changes
Add `Service` to `seo/signals.py PREFIXES` (with the chosen prefix) so a renamed service slug moves its Page-SEO record, as products/projects/jobs/legal already do. When a slug changes after launch, editors add a 301 (existing manager warns about chains).

## 5. Sitemap

- Engine inventory gains `kind="service"` entries; sitemap includes published services unless excluded by noindex/redirect/canonical rules.
- Optional `SEOGlobalSettings.sitemap_include_services` (additive field) for parity; otherwise treat services like pages (always eligible).
- Redirect sources (all aliases above) are automatically excluded from the sitemap (existing rule).
- Acceptance: `/sitemap.xml` lists every published page/service/product/project/job/legal URL once, no aliases, correct `lastmod`.

## 6. Structured data

| Page | Generated today | Plan |
|---|---|---|
| Home | Organization (+ContactPoint if enabled), WebSite | Keep. Fill `organization_name`, legal name (BD-06), logo. **Optional FAQPage** from the published FAQs actually rendered on Home (S-4) — only questions visible on the page |
| About / Contact / listings | AboutPage / ContactPage / CollectionPage | Keep |
| Service detail (new) | — | WebPage + BreadcrumbList (Home → Services → {service}) + optional `Service` (name, description, provider=Organization, areaServed only if verified) (S-5) |
| Product detail | SoftwareApplication + BreadcrumbList | Keep; `operatingSystem` from platforms, version from `current_version`. No offers/ratings invented |
| Project detail | WebPage + BreadcrumbList | Keep |
| Job detail | JobPosting + BreadcrumbList | Keep `/careers/<slug>` pages even though the design shows an inspector panel, so JobPosting stays valid |
| Testimonials | — | **Never** generate Review/AggregateRating. Only possible as custom JSON-LD for genuine reviews visible on the page (engine already warns) |

## 7. Page-level SEO control from the CMS

Unchanged workflow: editors draft in **SEO → Page optimization**, submit for review, admins approve/publish; `live` snapshot used publicly. New service detail paths appear automatically in the Page optimization list once registered in the inventory. Record defaults (`seo_title/seo_description`) remain editable on each record.

## 8. Protecting old URLs

| Risk | Protection |
|---|---|
| Existing URL removed | Option A removes none. Rule: every route in `App.tsx` before redesign must still resolve (200) or 301 after redesign |
| New route served as 404 by the server | Engine registration (S-1) + acceptance test that `spa_index` returns 200 for each service path |
| Unpublished service linked publicly | Engine returns 404/noindex for unpublished records (existing); link audit flags it |
| Hash deep links `/what-we-build#<slug>` used by existing home links and possibly shared | Keep the services page able to scroll to `#<slug>` anchors (cards get `id=slug`) — or redirect is impossible (hash never reaches server) |
| Query-string design URLs | Path-level 301 (§4.2) |

## 9. Missing technical capabilities (to implement in Phase 3)

| # | Capability | Required? |
|---|---|---|
| 1 | Service route kind in engine (inventory, resolve, sitemap, breadcrumbs, signals, link graph, image usage) | **Required** if service detail pages ship |
| 2 | `hero_highlight` included in `Entry.h1` | Required (audit accuracy) |
| 3 | FAQPage generation | Optional |
| 4 | Service schema | Optional |
| 5 | `sitemap_include_services` setting | Optional |
| 6 | Query-string-aware redirects | Not required |
| 7 | Canonical domain configured in production | Required (configuration, not code) |

## 10. SEO acceptance checklist (Phase 3 exit)

- [ ] `curl` of each public URL returns 200 with server SEO tags; unknown path returns 404.
- [ ] Each alias returns a single 301 hop to its canonical.
- [ ] `/sitemap.xml` contains only canonical, published, indexable URLs (incl. services).
- [ ] `/robots.txt` unchanged (or deliberately versioned).
- [ ] SEO → Content audit: no new critical issues; no `missing_h1`, `broken_internal_link`, `link_to_redirect` from redesigned templates.
- [ ] Structured-data screen shows no new warnings except the expected SoftwareApplication note.
- [ ] Page-SEO CSV export identical before/after for pre-existing paths.
- [ ] Lighthouse SEO score ≥ previous (100 recorded in `PROJECT_PROGRESS.md`).
