# Known Issues & Items Needing Owner Review

## Content that needs the owner (not changed by Phase 3)

The redesign renders whatever is in the CMS. These existing records look unfinished or risky, and
were left untouched because they are the owner's content:

| # | Record | Observation | Suggested action |
|---|---|---|---|
| C-1 | Product **Tavqen PDF**: logo, cover and first screenshot (`Screenshot 2026-10-27 183922.png`, uploaded 2026-11-22) | Shows third-party manga cover art ("Black Jack"). Using it as a product logo or cover is a copyright and trademark risk. | Replace with the app icon / a genuine UI screenshot in CMS → Products |
| C-2 | Projects `pdf` and `vpn` | Lowercase titles; summary equals title; covers are code-editor screenshots | Add real titles, summaries, challenge/solution/results, or unpublish |
| C-3 | About → Journey item "80+ Software launched" | Unverified numeric claim, with typos ("more the 80") | Verify and correct, or remove |
| C-4 | Job "UI/UX Developer" | Summary "we want developer"; closing date 2026-11-30 (today) | Complete or unpublish |
| C-5 | Services (8) | New detail fields (overview, challenge, solution, metrics, process, timeline, features) are empty, so detail pages show only title, description, technologies and deliverables | Fill in CMS → Services → *Detail page* (verified facts only) |
| C-6 | Team member "Aman" | Bio "it is good boy" | Edit in CMS → Team |
| C-7 | Product update "pdf" / "hhh" | Placeholder text, shown on the product page | Edit or unpublish |
| C-8 | Legal pages | Privacy and terms are unpublished, and their footer links inactive | Publish reviewed legal text |
| C-9 | `legal_name` | Empty, so the footer shows "© Tavqen Technology" | Enter the verified registered name in SEO → Settings when confirmed |
| C-10 | Home testimonials section | Created hidden; no testimonials were invented | Add genuine, permissioned testimonials, then make it visible |

## Technical

| # | Issue | Impact | Status |
|---|---|---|---|
| T-1 | Final Products `?id=` change not re-run in Playwright: port 5174 is occupied by a design-repo Vite server (not started by this work) | Low; covered by Vitest | Re-run `npx playwright test` when the port is free |
| T-2 | No ESLint config in the project | Lint not part of verification | Pre-existing; add a flat config in a future task if wanted |
| T-3 | Detail-level design URLs (`/services/website`, `/work/finora`, …) not redirected | They 404 (correct HTTP status) | Intentional: the design's sample slugs map to no real records |
| T-4 | Inter/Manrope fonts still bundled | Used by the CMS admin; public site uses Segoe UI/Selawik | By design; could be split per area later |
| T-5 | 3D scene module (`components/three`) unused by public pages | Dead code kept for rollback | Remove in a later cleanup once the redesign is accepted |
| T-6 | Public service API omits `seo_title`/`seo_description` | Client fallback uses title and summary; server-side tags are correct | Acceptable; the engine is authoritative |
| T-7 | Browser coverage Chromium only; no screen-reader pass | — | Not verified |
| T-8 | The earlier private Claude artifact (from Phase 2/3 prep) still exists; deletion was offered with no answer | Private to the owner | Awaiting owner decision |

## Repository / security

- `docs/SEO_ENGINE_USER_MANUAL.pdf` stays untracked, as decided.
- Nothing from Phase 3 is committed. No database backups, résumés, private media or `.env`
  files are part of the proposed commits.
- GitHub repository visibility and the earlier security-incident status were **not verified**. No
  Git history operations were performed.
