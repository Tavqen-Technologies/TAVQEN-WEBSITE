# Test Results (2026-11-30)

| Suite | Command | Result |
|---|---|---|
| Django | `backend: python manage.py test` | **237 tests, OK** (40.8 s) |
| Vitest | `website: npx vitest run` | **61/61 passed** (6 files), with 4 consecutive full runs green after the timeout fix below |
| Type check | `website: npx tsc -b` | **Clean** |
| Production build | `website: npm run build` | **Built** (≈1.6 s) |
| Playwright (full) | `website: npx playwright test` | **41/41 passed** (4.9 min), desktop and mobile projects |
| Lint | — | **Not run.** The project has no ESLint config or lint script (ESLint 10 finds no `eslint.config.*`). This predates Phase 3 and was not added, to avoid new tooling. |

## Baseline and what changed in the suites

- **Django:** 237 = all pre-existing tests plus 20 new ones in `apps/core/test_redesign.py`. No test removed.
  `apps/crm/tests.py` expected-field set extended by `services` and `services_labels`.
- **Vitest:** 52 before, now 61. No test removed. Ten `app.test.tsx` assertions were updated
  because the behaviour they asserted was intentionally replaced:
  - 7 routing tests asserted a WebGL scene per page. They now assert the redesign scope and that
    **no** scene is mounted.
  - Product and project list tests matched the old card link names. They now match the new card
    links and their hrefs.
  - The inquiry test used the old single project-type select. It now checks multi-service chips,
    no default selection, and the `services: ['web','ai']` payload.
- **New Vitest file** `src/test/redesign.test.tsx` (9 tests):
  - service detail (content, related links, switcher state);
  - empty blocks omitted;
  - unknown service → 404;
  - CMS item keys preserved and stats cleaned;
  - service preview path;
  - `?type=ai` deep link;
  - careers role board and consent;
  - legacy `/products?id=imagetool` opens ImageTool.
- `crm.test.tsx`: regression test for the proposal "Loading proposal" bug (T-1).
- **Playwright:** `public.spec.ts` rewritten for the redesign. It adds:
  - the service-detail route;
  - sitemap and server-side `<title>` for a service;
  - 4 design redirects (301);
  - multi-service inquiry submission;
  - consent error before a successful application.

  `responsive.spec.ts` now covers 360/390/768/1024/**1280**/1440 and adds the service detail route.

## Harness fixes (test infrastructure, not app code)

1. **T-1 / proposal page stuck on "Loading proposal":** `playwright.config.ts` forced SwiftShader
   for every test, which stalled headless Chromium natively for 125–158 s. It is now applied only
   where WebGL was needed (`SWIFTSHADER` in `e2e/helpers.ts`). Regression test in `crm.test.tsx`.
2. **e2e anonymous throttle:** `start-backend.mjs` already raised the login, submission and client
   throttles for tests. `THROTTLE_ANON` is now raised too, because the responsive matrix loads
   every public route at six widths from one IP. The first full run hit 184 × HTTP 429. Production
   defaults are unchanged.
3. **Vitest async timeout:** `configure({ asyncUtilTimeout: 5000 })` in `src/test/setup.ts`. Lazy
   route chunks occasionally took more than 1 s under parallel workers, which made a new test and
   an existing SEO test flaky.

## Not re-run after the final change

After the full 41/41 Playwright run, one small change was made: the Products page resolves legacy
`?id=` links. A targeted re-run of `public.spec.ts` + `responsive.spec.ts` could not start because
port 5174 (hard-coded in the e2e harness) was taken by a separate Vite dev server for the
**design** repository. That server was not started by this work, so it was left running. The
change is covered by Vitest (`legacy design product links`), and type check and build pass.
**Status: Not verified in Playwright.** Re-run with `npx playwright test` once port 5174 is free.

## Logs

Logs are in the session scratchpad: `e2e-phase3.log` (first run, 5 failures: throttle and title
assertion), `e2e-phase3-run2.log` (41 passed), `responsive-final.log`, `contrast-run1.log`.
