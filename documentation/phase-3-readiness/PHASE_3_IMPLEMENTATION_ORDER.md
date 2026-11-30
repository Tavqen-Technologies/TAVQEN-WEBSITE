# Phase 3 Implementation Order

Planning list only — **not permission to implement**. Maps the eleven requested implementation areas onto a safe order, using the Phase 2 workstreams (`documentation/phase-2-analysis/IMPLEMENTATION_BLUEPRINT.md`, WS-0…WS-12) and the approved decisions (`DESIGN_IMPLEMENTATION_REFERENCE.md`).

## 0. Gate before any step (Step 0)

| Item | Status | Required action |
|---|---|---|
| Existing work committed (baseline) | Pending approval | Execute the approved commits from `GIT_BASELINE_AUDIT.md §6` on a safety branch; tag `pre-redesign-baseline` |
| DB backup | ✅ Done | `D:\Tavqen_Backups\tavqen-db.sqlite3.phase3-readiness-2026-11-30_161315.bak` |
| Test baseline | ✅ Recorded | Known failures T-1…T-3 (`TEST_BASELINE_REPORT.md`) |
| Exposed DB backup in Git history | Open | Owner decision (G-1): credential rotation / repository visibility / history purge |
| T-1 public proposal page | Open | Fix separately or explicitly accept as known issue before redesign work starts |
| Legal name value | Open | Owner supplies the registered legal name |

## 1. Recommended order

| Step | Area (requested #) | Workstream | Depends on | Why this position |
|---|---|---|---|---|
| 1 | **CMS model extensions** (4) | WS-2 | Step 0 | Additive migrations first, on a clean baseline, while nothing in the UI depends on them; DB backup taken immediately before migrating |
| 2 | **SEO integration** (8) — engine support for `/what-we-build/<slug>`, `h1` with highlight, signals, image usage; alias redirects as data | WS-5 | 1 | New routes must be known to the engine before any page links to them (otherwise HTTP 404 + noindex) |
| 3 | **Shared components & design system** (2) — namespaced tokens, fonts (Selawik/system stack), utilities, `components/site/*`, button/field/badge variants | WS-1 | Step 0 (independent of 1–2; can run in parallel) | Every page depends on it; CMS styling must be proven unchanged here |
| 4 | **Frontend design integration** (1) — global chrome: Navbar capsule + progress line, Footer | WS-6 | 3 (+ GAP-01/09 fields from 1 for footer data) | Shared by all pages; easiest place to validate tokens in the real layout |
| 5 | **CMS administration improvements** (5) — items-editor schemas, section gallery, new fields in resources/settings, service detail preview path | WS-4 | 1 | Editors need these before content can be entered; developers need them to create realistic test content |
| 6 | **API and frontend content integration** (6) — serializers expose new fields, `lib/types.ts`, `lib/queries.ts` (`useService`), seed new section keys (`seed_site`) | WS-2 (serializers) + WS-3 | 1, 5 | Pages bind to real data, never to hard-coded design copy |
| 7 | **Page layouts on existing routes** (3) — Home, About (Company), What We Build (Services), new Service detail, Products, Product detail, Projects (Our Work), Project detail, Careers, Contact (Start a Project), Legal/404 restyle | WS-7 | 2, 3, 4, 6 | Order inside: detail templates first (most template-like) → listing pages → Home last (it aggregates all collections) |
| 8 | **Inquiry and job application forms** (9) — multi-service + AI, résumé + consent in the design forms; backend inquiry `services`/`ai` change | WS-8 | 1 (inquiry field), 7 (Contact/Careers layouts) | Backend change is small but touches CRM lead creation — run CRM tests immediately |
| 9 | **Media management** (7) — upload approved genuine assets with alt text; attach to products/sections; default OG image | WS-9 | 5 | Data work in the CMS; only approved assets (no Phase 1 critical-finding images) |
| 10 | **Responsive implementation** (10) — verify 360/390/768/1024/1280/1440; rendering-bug fixes B-3/B-4/B-6; reduced motion | WS-11 | 7, 8 | Done continuously per page, consolidated here; fix the e2e responsive timeouts (T-3) first so the suite is a reliable gate |
| 11 | **Final functional verification** (11) — full Django/unit/e2e suites, SEO checklist, CMS walkthrough, cross-browser, owner acceptance | WS-12 | all | Exit gate |

Content reconciliation (owner-approved copy entered by editors, test records corrected/unpublished — WS-10) runs alongside steps 7–9 and is gated by owner content decisions; it never deletes records without approval.

## 2. Dependency graph

```mermaid
flowchart LR
  S0[Step 0 Gate:<br/>approved commits, backup ✅,<br/>G-1 decision, T-1 decision] --> M[1 CMS model extensions]
  S0 --> DS[3 Design system]
  M --> SEO[2 SEO integration]
  M --> ADM[5 CMS admin improvements]
  M --> API[6 API & content integration]
  ADM --> API
  DS --> CH[4 Global chrome]
  M -. footer fields .-> CH
  SEO --> PG[7 Page layouts]
  DS --> PG
  CH --> PG
  API --> PG
  M --> FM[8 Forms]
  PG --> FM
  ADM --> MD[9 Media]
  PG --> RS[10 Responsive]
  FM --> RS
  MD --> FV[11 Final verification]
  RS --> FV
```

## 3. Safety rules for every step

1. One logical change per commit; descriptive messages; never `git add -A`.
2. Before any migration: `manage.py backup_db` (or the online-backup script) to `D:\Tavqen_Backups\` with a new timestamped name.
3. After each step: `manage.py check`, `makemigrations --check`, `manage.py test apps`, `npm run typecheck`, `npm test`; e2e for affected areas.
4. Additive migrations only; no data rewrites; no record deletions without approval.
5. CMS visual regression check after any change to `index.css`, `Button`, `Field`, `Badge`, `Navbar`, `Footer`.
6. SEO acceptance checks (`SEO_PRESERVATION_PLAN.md §10`) after steps 2, 7 and 11.
7. No package or environment changes without explicit approval.
