# CMS Current State

The CMS is a **custom React application** at `/admin/*` (`website/src/admin/`) inside the same Vite build as the public site, talking to Django REST endpoints under `/api/v1/admin/*`. Django's own admin exists at `/django-admin/` only as a super-admin fallback.

Status vocabulary: **EXISTS AND WORKS** (traced end-to-end: model → API → CMS UI → public rendering) · **EXISTS BUT NEEDS MODIFICATION** (works, but not enough for the new design) · **PARTIALLY IMPLEMENTED** · **DOES NOT EXIST** · **NEEDS FURTHER VERIFICATION** (code traced but not exercised at runtime in Phase 2).

> "Works" below means the code path was traced through model, serializer, viewset, CMS screen and public consumer. The application was **not run** in Phase 2; runtime behaviour is supported by the project's own test suites (last recorded green on 2026-11-22, before the CRM/SEO/portal work) — see `ORIGINAL_REPOSITORY_ANALYSIS.md §6`.

---

## 1. CMS architecture

```mermaid
flowchart TB
  subgraph Admin SPA (/admin/*)
    L[AdminLayout sidebar] --> D[DashboardPage]
    L --> PE[PagesListPage / PageEditPage + SectionEditor + FeaturedProductsPicker]
    L --> RL[ResourceListPage / ResourceEditPage<br/>generic, driven by resources.ts]
    L --> ML[MediaLibraryPage]
    L --> ST[SettingsPage]
    L --> SUB[Submissions: inquiries, applications]
    L --> SEO[SEO workspace: 13 screens]
    L --> CRM[CRM & proposals]
    L --> CP[Client management]
    L --> U[StaffPage, AuditLogPage, AccountPage]
  end
  RL -->|fields.tsx renderer| API[/api/v1/admin/<resource>/]
  PE --> API2[/api/v1/admin/pages/, /page-sections/]
  SEO --> API3[/api/v1/admin/seo/*]
```

- **Generic resource engine:** `website/src/admin/resources.ts` declares each module (endpoint, list columns, filters, field definitions, preview path). `ResourceListPage`/`ResourceEditPage` render lists and forms from it; `fields.tsx` renders field types `text, textarea, number, boolean, select, date, color, slug, url, email, tags, items, links, downloads, media, gallery, relation, relationMulti`.
- **`items` field** renders a `Repeater` with exactly two columns: **title** and **description** (`fields.tsx:236-237`). The backend accepts any extra keys in `items`, but the CMS cannot edit them today.
- **Pages** have a dedicated editor (`admin/pages/PagesEditor.tsx`) that edits the page hero/SEO fields (`PAGE_FIELDS`) and each existing section (`SECTION_FIELDS`: eyebrow, title, body, items, cta label/url, image, order, visible). Home → `featured_products` uses an ordered product picker instead of items.
- **No "add section" UI** in the page editor: sections are created by `seed_site` (or the API, which allows `create` with `pages.edit`).
- Permissions are mirrored in the UI (`admin/access.ts`, `can(user, 'x.y')`) and enforced on the server (`apps/core/access.py`).

## 2. Sidebar modules (from `admin/AdminLayout.tsx`)

| Group | Modules |
|---|---|
| Overview | Dashboard |
| Website | Pages & sections, Services, Team, FAQs, Legal pages, Navigation & footer, Media library |
| Products | Products, Product categories, Product updates |
| Portfolio | Projects, Project categories, Case studies |
| Inbox & careers | Inquiries, Job openings, Applications |
| Sales | Sales overview, Leads, Follow-ups, Proposals, Proposal templates, Proposal settings |
| Clients | Client overview, Organizations, Invitations, Client users, Client projects, Support tickets, Client documents, Approvals, Invoices, Client activity |
| SEO | SEO overview, Page optimization, Bulk import & export, Content audit, SEO tasks, Redirect manager, Sitemap & robots, Structured data, Image SEO, Internal linking, Search performance, SEO reports, SEO settings |
| System | Site settings, Staff & permissions, Audit log |

## 3. Feature-by-feature classification

| # | Feature | How it works (traced) | Status | Note for redesign |
|---|---|---|---|---|
| 1 | Dashboard | `DashboardView` real counts per permitted resource, recent inquiries, recent audit activity | EXISTS AND WORKS | Add counts for any new collection |
| 2 | Page management | 7 fixed `PageContent` records; list + editor; publish/unpublish; `?preview=1` link | EXISTS AND WORKS | Reuse for all 7 design pages (if URLs preserved) |
| 3 | Hero editing | Eyebrow, title, subtitle, 2 CTA label/link pairs, OG image | EXISTS BUT NEEDS MODIFICATION | Design heroes need a **highlight phrase**; Home hero needs a **showcase image list**; Company hero needs location line/founded year (settings) |
| 4 | Section management | Keyed `PageSection` per page; edit eyebrow/title/body/items/CTA/image/order/visibility | EXISTS BUT NEEDS MODIFICATION | Need `highlight`; items need extra keys (icon, tag, points, tagline…); new section keys must be seeded |
| 5 | Dynamic sections / page builder | Not a page builder: section *order and layout* are fixed by React components; editors change content and visibility only | EXISTS AND WORKS (by design) | Keep this model — the design is a fixed layout |
| 6 | JSON-based content | `PageSection.items`, `Service.deliverables/technologies`, `Product.features/platforms/download_links`, `JobOpening.responsibilities…`, `SiteSettings.social_links` | EXISTS AND WORKS | Extend `items` editor; add JSON fields for stats/metrics/process |
| 7 | Hard-coded frontend content | Fallback hero copy (`lib/fallback.ts`), default nav/footer, home "Start here" routes, empty-state texts, form option lists (project types, budgets in USD, timelines) | PARTIALLY (intentionally hard-coded) | Design labels/micro-copy can stay static; budgets/service options must align with BD-09 |
| 8 | API-driven content | TanStack Query from public endpoints; preview for staff | EXISTS AND WORKS | Reuse |
| 9 | Image uploads | `MediaLibraryPage`: multi-upload/drag-drop, server validation & WebP optimisation | EXISTS AND WORKS | Reuse |
| 10 | Media library metadata | Title, alt text, caption, decorative flag; delete with permission; Image SEO screen lists usage | EXISTS AND WORKS | Alt text missing on all 4 local assets |
| 11 | Navigation management | `NavigationItem` CRUD: header/footer/legal, group, order, active, new tab; Navbar/Footer consume `/navigation/` with built-in defaults | EXISTS AND WORKS | Labels can become "Company/Services/SaaS Products/Our Work" without code. **Footer link badges do not exist**. Header CTA label is derived from the `/contact` nav item |
| 12 | Service management | `Service` CRUD with title, slug, summary, description, icon, image, technologies, deliverables, related projects, SEO, publish | EXISTS BUT NEEDS MODIFICATION | No detail page; needs ~13 additional fields for design service detail + related services |
| 13 | Product management | Full CRUD incl. category, lifecycle, platforms, features, verified downloads, version, logo/cover, accent, screenshots gallery, related products, SEO | EXISTS AND WORKS (minor gaps) | Needs `stats`, feature `benefit` key; phone-card tagline content (if kept) |
| 14 | Product categories | CRUD with product counts | EXISTS AND WORKS | — |
| 15 | Product updates | CRUD | EXISTS AND WORKS | Not shown in design |
| 16 | Project management | CRUD incl. kind, progress, category, client name, year, technologies, case-study fields, links, cover, gallery, featured | EXISTS BUT NEEDS MODIFICATION | Needs short title, impact, stats, accent |
| 17 | Case studies | 1:1 project write-up with sections | EXISTS AND WORKS | Not in design |
| 18 | Blog / articles | — | DOES NOT EXIST | Not required by the design |
| 19 | Testimonials | — | DOES NOT EXIST | Required only if BD-02 confirms genuine testimonials |
| 20 | FAQs | CRUD with free-text category, order, publish; public `/faqs/?category=` | EXISTS AND WORKS | Design shows FAQ on Home with category chips derived from data |
| 21 | Contact information | `SiteSettings` contact email, careers email, phone, address, social links, accepting-projects flag | EXISTS BUT NEEDS MODIFICATION | Missing WhatsApp, office hours, availability text |
| 22 | Footer | Footer text, footer note, nav footer groups, legal row (published legal pages only), socials, contact column | EXISTS BUT NEEDS MODIFICATION | Missing link badges and status text; legal-bar name source (`site_name`) vs design legal name |
| 23 | SEO configuration | Full SEO workspace (see `SEO_ENGINE_ANALYSIS.md`) | EXISTS AND WORKS | Must learn the new service-detail route |
| 24 | Publishing workflow | Draft/Published/Archived with explicit actions and audit | EXISTS AND WORKS | Reuse for new fields/models |
| 25 | Draft preview | `?preview=1` for signed-in staff on page/product/project/job | EXISTS AND WORKS | Add to service detail |
| 26 | User permissions | Role defaults + per-user grants; server-enforced | EXISTS AND WORKS | Register any new resource |
| 27 | Validation | Model `full_clean` via `ModelCleanMixin`, JSON validators, URL validation, hex colour validation, image validation | EXISTS AND WORKS | Add validators for new JSON shapes |
| 28 | Audit trail | Every CMS write in `AuditLog` | EXISTS AND WORKS | Automatic for new viewsets |
| 29 | Inquiries inbox | List/detail/status/notes; CRM lead auto-created | EXISTS AND WORKS | Must accept design form payload (BD-09) |
| 30 | Applications inbox | List/detail/status/notes; private résumé download | EXISTS AND WORKS | Design form lacks résumé/consent (BD-10) |
| 31 | Job openings | CRUD with department, location, type, workplace, summary, description, lists, closing date | EXISTS BUT NEEDS MODIFICATION | Needs code, experience, compensation, tech stack |
| 32 | Team | CRUD | EXISTS AND WORKS | Not in design (BD-14) |
| 33 | Legal pages | CRUD with markdown-like body; drafts hidden | EXISTS AND WORKS | Content missing (BD-12) |
| 34 | Site settings | Brand, contact, footer, SEO defaults | EXISTS BUT NEEDS MODIFICATION | See #21/#22 |
| 35 | Section header block (eyebrow + title + highlight + description) | eyebrow/title/body exist on sections | PARTIALLY IMPLEMENTED | Add `highlight` |
| 36 | CTA banner block | Section with eyebrow/title/body/cta_label/cta_url (`CtaBand`) | PARTIALLY IMPLEMENTED | Secondary button + note fields missing (Products CTA) — can use items or new fields |
| 37 | Computed counts | Product/project category counts via API annotations (`product_count`, `project_count`) | EXISTS AND WORKS (categories) | Design counters ("4 Client Deliverables", "01 / 04") computed in React |
| 38 | Featured-on-home selection | Products: ordered picker (`SectionProduct`) synced to `is_featured`; Projects: `is_featured` flag, first 4 | EXISTS AND WORKS | Services teaser (2 of N) needs a rule (first N by order, or a featured flag) |
| 39 | Hero showcase image collection | Only one `image` per section | DOES NOT EXIST | `SectionMedia` (ordered) or items with media ids |
| 40 | Department / perks collections | Department is free text on jobs; careers `why` section items (title/description) exist | PARTIALLY IMPLEMENTED | Perks = careers section items + icon key |
| 41 | Form success messages editable | Hard-coded in `InquiryForm`/`ApplicationForm` | DOES NOT EXIST | Optional: section fields on contact/careers pages |
| 42 | Spam protection / throttling | Honeypot + DRF throttle + Nginx `limit_req` | EXISTS AND WORKS | Keep |
| 43 | Multi-language | — | DOES NOT EXIST | Not required |

## 4. How an administrator manages content today (traced)

1. Signs in at `/admin/login` (session + CSRF).
2. **Pages & sections:** opens e.g. "Home", edits hero fields, expands a section, edits copy or items, saves; publishes the page (admins). Previews with `?preview=1`.
3. **Collections:** Services/Products/Projects/FAQs/Jobs via generic list/edit screens; publishes per record.
4. **Navigation & footer:** adds/reorders links per location/group.
5. **Media:** uploads images, adds alt text, picks them in media fields.
6. **Site settings:** contact details, socials, footer text, default SEO.
7. **SEO:** Page optimization per path (draft → review → publish), redirects, sitemap/robots, structured data, audit.

## 5. Content model style summary

| Approach | Used? | Where |
|---|---|---|
| Page-specific models | Yes (one `PageContent` row per page key) | cms |
| Reusable content models | Yes | Service, Product, Project, FAQ, JobOpening, TeamMember, LegalPage |
| Dynamic sections | Keyed sections with fixed rendering per key | `PageSection` |
| JSON-based content | Yes (lists) | items, features, deliverables, technologies, links |
| Hard-coded frontend content | Limited (fallback, defaults, form options, labels) | `lib/fallback.ts`, Navbar/Footer defaults, forms |
| API-driven content | Yes | all public pages |

**Conclusion:** the CMS is well-suited to the new design. The design is a fixed-layout site whose repeatable content maps onto existing collections plus keyed sections; the required work is **field-level extension and CMS editor enhancements**, not a new CMS or page builder.
