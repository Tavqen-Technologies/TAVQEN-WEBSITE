# Backend Changes

All changes are additive. No model, field, endpoint or permission was removed or renamed.

## Models

| App | Change |
|---|---|
| `core/validators.py` | `validate_value_label_list` (≤6, value + label required), `validate_step_list` (≤8) |
| `cms` | `SiteSettings`: `whatsapp_number`, `office_hours`, `availability_text`. `NavigationItem`: `badge`. `PageContent`: `hero_highlight`. `PageSection`: `highlight`, `secondary_label`, `secondary_url`, `note`. **New** `SectionMedia(section, media, caption, display_order)`, unique (section, media). |
| `services` | `short_title`, `badge`, `tagline`, `overview`, `challenge`, `solution`, `timeline`, `engagement_model`, `cta_label`, `features` (strings), `metrics` (value/label), `process` (steps), `visual_type`, `related_services` (M2M self, asymmetric). Icon choice `ai`. |
| `products` | `stats` |
| `projects` | `short_title`, `impact`, `stats`, `accent_color` (validated `#RRGGBB`) |
| `careers` | `code`, `experience`, `compensation`, `tech_stack` |
| `inquiries` | `ProjectType.AI` ("AI solutions & automation"); `services` JSON list |

`crm.Lead.service_interest` and `proposals.ProposalTemplate.service_type` reuse the project-type
choices, so each got a choices-only migration (no SQL).

## Serializers and views

- **cms:** site settings expose `legal_name` (read-only, from `SEOGlobalSettings.organization_legal_name`;
  empty until the owner enters a verified value) and the new settings fields. Sections expose
  `highlight`, secondary CTA, `note`, and `media` (public gallery representation). The admin
  section serializer accepts `media` (write) and returns `media_items` (read). Queries prefetch
  `media_items__media`.
- **services:** `DETAIL_FIELDS`. Public `related_services` returns published services only (max 3);
  the admin version excludes self (max 6). Public detail now includes `status`, so CMS previews
  show the preview banner.
- **products:** the list adds `preview_screenshots` (first 8, prefetched); detail and admin add `stats`.
- **projects:** the list adds `short_title` and `accent_color`; detail adds `impact` and `stats`.
- **careers:** list and admin add the four new fields.
- **inquiries:** `services` (≤10 valid project types). `validate()` removes duplicates, puts a
  legacy `project_type` first if it is missing from the list, sets `project_type = services[0]`,
  and rejects a project inquiry with no service. The admin serializer adds `services` and
  `services_labels`. The notification email gains a `Services:` line. CRM lead creation is unchanged.

## SEO engine

See [SEO_INTEGRATION_REPORT.md](SEO_INTEGRATION_REPORT.md).

## Management commands

| Command | Purpose | Safety |
|---|---|---|
| `seed_site` (extended) | Adds `REDESIGN_SECTIONS` and `DESIGN_REDIRECTS` | Create-only (`get_or_create`); never overwrites |
| `import_design_assets` (new) | Imports genuine Tavqen PDF / VPlayer screenshots and home showcase images from the design repo through the media pipeline (`validate_and_optimize`) | Idempotent (`design-` filename prefix); fills **empty** product fields only; `--dry-run`, `--source` |
| `apply_design_navigation` (new) | Header labels/order to the design | Skips editor-changed labels; idempotent; `--dry-run` |

## Tests added

`apps/core/test_redesign.py` (20 tests) covers:

- service SEO and the SPA 200/404 routes;
- sitemap entries and slug moves;
- h1 composition and related services;
- metrics validation;
- redirects and their idempotency;
- inquiry services, AI and the legacy `project_type`;
- section media and site settings `legal_name`;
- the navigation command (dry run, editor-change protection, idempotency);
- service `status` exposure.

`apps/crm/tests.py`: the inquiry-boundary field set now includes `services` and `services_labels`.
