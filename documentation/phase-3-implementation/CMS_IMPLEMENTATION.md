# CMS Implementation

The existing React CMS (`/admin`) remains the only CMS. All new data is edited through the
existing generic list/edit screens and the Pages editor, which are driven by
`website/src/admin/resources.ts`. Permissions are unchanged and are still enforced by the Django
API (`apps/core/access.py`).

## New editable fields

| Screen | New fields |
|---|---|
| **Services** | short title, illustration (`visual_type`), badge, tagline, button label; *Detail page* group: overview, challenge, solution, highlights (`features`), key facts (`metrics`, ≤6), process steps (≤8), timeline, engagement model, related services (≤3 shown). Icon choice `ai` added. Preview now opens `/what-we-build/<slug>`. |
| **Products** | key facts (`stats`, ≤6); feature rows gain optional *icon* and *user benefit* |
| **Projects** | short title, accent colour, impact statement, key facts (`stats`) |
| **Careers** | role code, experience, compensation, tech stack |
| **Navigation** | badge |
| **Pages** (hero) | hero highlighted words |
| **Pages** (sections) | highlighted words, secondary button label/link, small note, **gallery** (`SectionMedia`), and optional per-item keys: icon, eyebrow/tag, badge, category, link, bullet points |
| **Settings** | availability message, WhatsApp number, office hours |

New editor controls in `admin/fields.tsx`:

- `stats`: value/label repeater, max 6.
- `steps`: title/description repeater, max 8.
- `items` gains configurable extra columns, including a one-per-line `list` column.

## Bug fixed: item keys were dropped on save

Before Phase 3, `toPayloadValue` reduced every `items` row to `{title, description}`. Saving any
section in the CMS would therefore have erased extra keys that the site uses (for example the
home "Why" principles' `icon`, `tag` and `points`, and product feature `benefit`). Rows now keep
all their keys. Empty rows and blank list entries are removed. Covered by
`src/test/redesign.test.tsx › CMS payloads`.

## How design blocks map to CMS data

| Page / block | Source |
|---|---|
| Home hero + marquee | Page `home` hero; section `hero_showcase` gallery (genuine product images) |
| Home services / products / work | Published services (first 2), featured products (2), featured projects |
| Home why / process / FAQ | Sections `why` (items with icon, tag, points), `approach`, `faq` + FAQ records |
| Home testimonials | Section `testimonials` exists but is **hidden** (`is_visible=False`); no testimonials were invented |
| Company | Sections `introduction`, `story`, `direction`, `mission`, `vision`, `values`, `philosophy`, `team`, `journey`, `capabilities`, `future`, `cta` + Team records |
| Services | Page `what-we-build`; sections `overview`, `reasons`, `cta` + Service records |
| Service detail | Service record fields only |
| Products | Page `products`; sections `overview`, `empty`, `principles`, `lifecycle`, `cta` + Product/Category records |
| Our Work | Page `projects`; sections `empty`, `cta` + Project/Category records |
| Careers | Page `careers`; sections `why`, `culture`, `approach`, `openings`, `internships`, `open_application` + JobOpening records |
| Start a Project | Page `contact`; sections `start_project`, `general`, `collaboration`, `details`, `call`, `faq` + Site settings |
| Footer | Navigation (footer groups, legal row), published services, products, site settings, `legal_name` from SEO settings |

The redesign sections were created by `seed_site` with display order 100+ and only where
missing, so existing sections and their order were not touched.

## Navigation

Header labels in the development DB were changed by `manage.py apply_design_navigation` to
Home · Company · Services · Products · Our Work · Careers · Start a Project. URLs are unchanged.
The command skips any item whose label an editor has already changed, is idempotent, and supports
`--dry-run`. Fresh installs (`seed_site` on an empty navigation table) get the same labels. To
revert, edit the labels in CMS → Navigation.
