# Tavqen Website — Feature Guide

A quick reference to what the site does and how each part works. For setup, deployment and the full API see the documents linked at the end.

## 1. How the system fits together

```
Browser ──► React SPA (Vite build, served by Nginx)
              ├── /              public website (pages filled from the CMS)
              ├── /admin/*       staff CMS
              └── /client/*      client portal
                     │  /api/v1/* (JSON, cookie session + CSRF)
                     ▼
              Django 6 + DRF ──► SQLite (PostgreSQL path documented in DATABASE.md)
                     │
                     └── media uploads (public) · private files (resumes, client documents)
```

- The public site reads its text, navigation, FAQs, products, projects, team and jobs from the API. Anything not yet published shows a designed empty state; nothing is invented.
- Every change made in the CMS is written to the audit log.

## 2. Public website

| Route | What it shows |
| --- | --- |
| `/` | Home: hero, featured products and projects (chosen in CMS), services. |
| `/what-we-build` | The services Tavqen offers (eight disciplines). |
| `/products`, `/products/:slug` | Tavqen's own software. Download buttons appear only for *Available* products with verified links. |
| `/projects`, `/projects/:slug` | Portfolio with categories and case studies. |
| `/about` | Team, mission and values. |
| `/careers`, `/careers/:slug` | Open roles and an application form (with résumé upload). |
| `/contact` | Inquiry form. |
| `/legal/:slug` | Privacy, terms and other legal pages (seeded as drafts until written). |
| anything else | Not-found page. |

Each public page has its own SEO title, description, Open Graph data and structured data, managed in the CMS.

### Forms

- **Inquiry form** (`/contact`, also linked from pages). Fields: type (*Start a project*, *General inquiry*, *Business collaboration*), name, email, phone, company, project type (web, mobile, custom software, game, UI/UX, backend, cloud, digital product, other), description, budget range, timeline, reference URL, preferred contact method. Stored as a new inquiry for the team to triage.
- **Job application form** (on a job page). Fields: name, email, phone, résumé file, portfolio, LinkedIn, cover message. Résumés are stored in private storage, never served publicly.
- Both forms record IP address and user agent for abuse control and are rate-limited.

### 3D and motion

- Seven 3D scenes (Home, About, What we build, Products, Projects, Careers, Contact) are built with Three.js and lazy-loaded.
- Each scene has a static fallback for devices or browsers that cannot run WebGL.
- Motion is limited to reveal-on-scroll and split-heading effects.

## 3. Staff CMS (`/admin/`)

Sign in with a staff account. The sidebar is grouped as follows; items are hidden if your role lacks access.

| Group | Modules | Notes |
| --- | --- | --- |
| Overview | Dashboard | Counts and recent activity. |
| Content | Pages & sections, Services, Products, Product categories, Product updates, Projects, Project categories, Case studies, Team, Job openings, FAQs, Media library | Each list supports filters, search and publish status (Draft / Published / Archived). |
| Submissions | Inquiries, Applications | Triage by status: New, In progress, Closed, Spam. Internal notes are never shown publicly. |
| Clients | Client overview, Organizations, Invitations, Client users, Client projects, Support tickets, Client documents, Approvals, Invoices, Client activity | Staff side of the client portal (see §5). |
| SEO | Overview, Page optimization, Bulk import & export, Content audit, SEO tasks, Redirect manager, Sitemap & robots, Structured data, Image SEO, Internal linking, Search performance, SEO reports, SEO settings | See §4. |
| Settings | Site settings, Navigation & footer, Legal pages, Administrators, Audit log | Administrators and the audit log are restricted to higher roles. |

### How content editing works

- **Pages & sections:** each public page is made of named sections (for example Home → `featured_products`). Editing a section changes only that block.
- **Featured products/projects:** chosen in *Pages & sections → Home*, which is the single place to control ordering on the home page.
- **Publishing:** content is public only when *Published*. Drafts and archived items never reach the API.
- **Media library:** uploads are checked against an allow-list of image types and a size limit, then converted to WebP (max edge 2560 px) and stripped of unsafe content. Each item has an alt-text field, or can be marked decorative.
- **Products and projects** carry lifecycle status (In development, Coming soon, Available, Discontinued) and an optional download list. Only links marked *verified* are shown.

### Roles

| Role | Access |
| --- | --- |
| Super admin | Everything, including user management and Django's built-in admin (`/django-admin/`). |
| Admin | All content, submissions, settings and SEO; no user management. |
| Editor | Creates and edits content as drafts only; cannot publish, delete, view submissions, or change settings or users. |

Client accounts (role *Client portal user*) cannot sign in to the CMS.

## 4. SEO workspace

Everything here is managed in the CMS; there is no need to edit HTML.

- **Page optimization:** per-page title, description, keywords (for editorial planning only), canonical URL and robots directives. Overrides are reviewed before going live.
- **Content audit:** scans public pages and reports issues (missing titles or descriptions, duplicates, thin content, broken internal links) with a health score. Each run is saved for history.
- **Redirect manager:** create 301/302 rules. Active rules are applied on the public site.
- **Sitemap & robots:** the sitemap is generated from published content. `robots.txt` can be edited, validated and restored to default.
- **Structured data:** organization, breadcrumb and page-type JSON-LD are generated automatically; custom blocks are validated before saving.
- **Image SEO:** checks alt text and file names on media.
- **Search performance:** manual import of search-console exports, shown alongside page data.
- **Bulk editing:** export SEO fields to a file, preview changes, then apply.
- **Team:** an SEO team view (`/api/v1/admin/seo/team/`) for the editorial side.
- **Overview (Phase 3):** site hygiene score (unchanged formula), live findings, “Needs attention” grouped by check with links to fix, progress with written definitions (pages optimized, issues resolved/remaining, content audit worked through, image SEO, pages reviewed, pending reviews), findings over time from saved audits, “My work”, and a data-sources panel separating live engine checks, saved records and Search Console imports.
- **Verified resolution:** marking an audit finding resolved re-runs the checks; the server refuses while the problem is still detected. Ignoring needs a reason.
- **SEO tasks:** assign work (optionally linked to a page or a finding) with due dates, priority and comments; To do → In progress → In review → Completed. Only SEO publishers create, assign and complete; assignees move their own tasks to review. Completing a task never resolves a finding.
- **Search performance:** period comparison between the latest and previous import of the same type (gaining / losing visibility) and CTR opportunities, all labelled as imported Search Console data.
- **Internal linking:** incoming/outgoing link counts per page, pages without incoming links, broken links and relationship-based suggestions for review (never inserted automatically).
- **SEO reports:** choose a period; saved audits, issues detected/resolved, pages published, tasks completed, site condition now and overlapping Search Console imports. CSV download and print/save as PDF. Every section names its source.
- **Not built:** a direct Google Search Console connection (needs a Google Cloud OAuth client, a verified property, server-side token storage and a scheduler — CSV import stays the supported path), keyword rank tracking.

## 5. Client portal (`/client/*`)

A separate, private workspace for Tavqen's clients. It has no connection to any other system; staff publish everything manually.

- **Onboarding is manual:** staff create an organization, approve it, then invite people by email. The first person who accepts becomes the organization owner. Invitations are single-use and expire.
- **Client features:**
  - Dashboard: summary figures, "Needs your attention" (approvals, replies awaited, reviews, overdue/due-soon invoices), project progress with next milestone and latest update, recent activity.
  - Organization profile with "Your access" (changes go through a staff-reviewed request).
  - Members: invite and manage colleagues within their organization.
  - Projects: timeline with delayed milestones, updates (with attached documents), deliverables, Tavqen contact, project activity.
  - Documents: download files staff have shared, with version numbers (old versions kept privately).
  - Approvals: approve or request changes; revision rounds with a permanent decision history tied to document versions.
  - Support tickets: open tickets, attach files, reply, close and reopen.
  - Invoices: summary, detail page, generated PDF, payment history and payment instructions (no online payment).
  - Activity feed and notifications (in-app; email when SMTP is configured; scheduled due-date reminders).
- **Visibility rules:** clients never see draft invoices, staff-only documents, or internal notes.
- **Permissions:** role-based with per-member overrides. Members see no projects until staff grant access.
- **Security:** private file storage, extension and content checks on uploads, authorised downloads only, suspended organizations are signed out immediately.

Full design and a manual test checklist: [CLIENT_PORTAL.md](CLIENT_PORTAL.md).

## 6. Accounts and security

- Staff sign in at `/admin/` with email and password; client users sign in at `/client/`.
- Password change and reset (email link) are available to both.
- CSRF protection on all writes; session cookies are HTTP-only.
- Login and form endpoints are throttled.
- Every important action (content change, status change, client action) is recorded in the audit log.
- See [SECURITY.md](../SECURITY.md) for the full model.

## 7. Operations

| Task | Command |
| --- | --- |
| Create the first database and seed default content | `python manage.py migrate` then `python manage.py seed_site` |
| Create an admin | `python manage.py create_admin --email you@example.com` |
| Back up the database | `python manage.py backup_db --dest ./backups` |
| Run backend tests | `cd backend && python manage.py test apps` |
| Run frontend tests | `cd website && npm test` |
| Build the site | `cd website && npm run build` |

`seed_site` is idempotent: it creates the default pages, services, navigation, FAQs and draft product entries without overwriting edits.

## 8. Quick API map

| Area | Base path |
| --- | --- |
| Public content (services, products, projects, team, careers, FAQs, legal) | `/api/v1/…` (read-only) |
| Submissions | `POST /api/v1/inquiries/`, `POST /api/v1/applications/` |
| Site settings, navigation, page content | `/api/v1/site-settings/`, `/api/v1/navigation/`, `/api/v1/pages/<key>/` |
| Auth | `/api/v1/auth/…` |
| CMS | `/api/v1/admin/…` |
| SEO workspace | `/api/v1/admin/seo/…` |
| Client portal | `/api/v1/client/…` |
| Client management (staff) | `/api/v1/admin/clients/…` |
| API docs | `/api/docs/` (Swagger), `/api/redoc/`, schema at `/api/schema/` |

## Related documents

- [README.md](../README.md): setup and common commands
- [ARCHITECTURE.md](../ARCHITECTURE.md): code structure
- [API_DOCUMENTATION.md](../API_DOCUMENTATION.md): endpoints and errors
- [DATABASE.md](../DATABASE.md), [ENVIRONMENT.md](../ENVIRONMENT.md), [DEPLOYMENT.md](../DEPLOYMENT.md), [SECURITY.md](../SECURITY.md), [TESTING.md](../TESTING.md)
- [CLIENT_PORTAL.md](CLIENT_PORTAL.md): client portal design and checklist
