# URL and Redirect Report

## Preserved URLs (unchanged)

`/`, `/about`, `/what-we-build`, `/products`, `/products/<slug>`, `/projects`,
`/projects/<slug>`, `/careers`, `/careers/<slug>`, `/contact`, `/legal/<slug>`, `/admin/*`,
client portal routes, `/p/<token>` proposals, `/api/v1/*`, `/sitemap.xml`, `/robots.txt`,
media URLs.

## New route

`/what-we-build/<slug>`: the service detail page (React route plus SEO engine entry). Old
`/what-we-build#<slug>` deep links still work: the services page scrolls to the matching card.
Links that pointed at the anchor now point at the detail page:

- footer services;
- project → services;
- CMS preview.

## Design URLs → existing URLs (301, `RedirectRule`)

| From | To |
|---|---|
| `/home` | `/` |
| `/company` | `/about` |
| `/services`, `/service` | `/what-we-build` |
| `/product` | `/products` |
| `/our-work`, `/work` | `/projects` |
| `/career` | `/careers` |
| `/start-a-project`, `/project` | `/contact` |

The rules are created by `seed_site` with `get_or_create` and never override an existing rule for
the same path. They are editable in *SEO → Redirects*. All 10 return 301 on the review server, and
4 are asserted in Playwright.

## Navigation labels vs URLs

Labels follow the design (Company, Services, Our Work, Start a Project), but every link points to
the original URL, so there are no redirect hops inside the site.

## Not done

Detail-level design URLs (for example `/services/website`, `/work/finora`) were not mapped. The
design's sample slugs do not correspond to real records, and mapping them would point at invented
content. See KNOWN_ISSUES.
