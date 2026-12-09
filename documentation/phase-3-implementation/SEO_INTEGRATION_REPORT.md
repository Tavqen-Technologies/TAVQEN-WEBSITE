# SEO Integration Report

## Service detail pages in the engine (`apps/seo/engine.py`)

- `SERVICE_PREFIX = "/what-we-build/"`, `KIND_LABELS["service"]`.
- `_service_entry()` builds title, description, canonical, robots, OG/Twitter and images from the
  Service record. SEO overrides from *SEO → Page optimization* apply as for other kinds.
- `entry_for_path` resolves `/what-we-build/<slug>`. `spa_index` serves 200 with injected tags for
  published services and a **real HTTP 404** for unknown or unpublished slugs.
- **JSON-LD:** `Service` (name, url, provider, description, serviceType, image) and a
  `BreadcrumbList` (Home › Services › Service).
- **Sitemap:** services included (`"service": True`).
- **Link graph:** home → services, the `/what-we-build` listing → each service, and service →
  related services. `related_suggestions` covers services.
- **Page h1** used for audits is `hero_title + hero_highlight`. Section gallery images are counted
  as page images.
- `signals.py`: a service slug change creates a redirect (prefix `/what-we-build/`).
- `views.py` media usage reports the service image against its detail path and includes `SectionMedia`.

## Verified (review server, curl)

```
GET /what-we-build/web-development  → 200
  <title data-seo="server">Web Development | Tavqen Technology</title>
  rel="canonical" href=".../what-we-build/web-development"
  "@type":"Service", "@type":"BreadcrumbList"
GET /what-we-build/not-real          → 404
sitemap.xml → /what-we-build + all 8 /what-we-build/<slug> URLs
```

The Playwright test `server injects SEO metadata, sitemap and design redirects` asserts the same on
the e2e server.

## Client side

`ServiceDetailPage` uses the existing `Seo` component (fallback tags only; the server-injected tags
are authoritative). The public service API does not expose `seo_title`/`seo_description`, so the
client falls back to title and summary. The server engine applies the SEO fields.
