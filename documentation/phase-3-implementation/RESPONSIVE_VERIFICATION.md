# Responsive & Accessibility Verification

## Method

- Real Chromium (Playwright) against the review stack: Vite (`localhost:5176`) proxying to Django
  (`127.0.0.1:8003`) on a **scratch copy** of the development DB with the real media folder.
- For each route and width the script records:
  - HTTP status;
  - horizontal overflow (`scrollWidth − clientWidth`);
  - page height;
  - the h1;
  - console errors.
- Every capture was inspected visually, and key views were compared with the Phase 1 design
  screenshots (`documentation/design-analysis/screenshots/…`).
- The automated Playwright responsive matrix (360/390/768/1024/1280/1440 on 9 routes, against a
  freshly seeded DB) passed in the full run.

## Results: 13 routes × 4 widths (390 / 768 / 1280 / 1440)

| Route | 390 | 768 | 1280 | 1440 |
|---|---|---|---|---|
| `/` | ✓ | ✓ | ✓ | ✓ |
| `/what-we-build` | ✓ | ✓ | ✓ | ✓ |
| `/what-we-build/web-development` | ✓ | ✓ | ✓ | ✓ |
| `/products` | ✓ | ✓ | ✓ | ✓ |
| `/products/tavqen-pdf` | ✓ | ✓ | ✓ | ✓ |
| `/projects` | ✓ | ✓ | ✓ | ✓ |
| `/projects/pdf` | ✓ | ✓ | ✓ | ✓ |
| `/about` | ✓ | ✓ | ✓ | ✓ |
| `/careers` | ✓ | ✓ | ✓ | ✓ |
| `/careers/uiuxdev` | ✓ | ✓ | ✓ | ✓ |
| `/contact` | ✓ | ✓ | ✓ | ✓ |
| `/legal/privacy-policy` | 404 page ✓ | ✓ | ✓ | ✓ |
| `/nope` (unknown) | 404 page ✓ | ✓ | ✓ | ✓ |

✓ means status 200, **0 px horizontal overflow**, correct h1, and no console errors. The only
console entries were the expected API 404s for `/legal/privacy-policy`: that legal page is
unpublished in the dev DB, and its footer link is inactive.

52/52 captures have 0 overflow. The first capture attempt hit the API's anonymous rate limit
(HTTP 429) and was discarded. The review server was restarted with a higher `THROTTLE_ANON`
(review only) and the full matrix was re-captured.

## Issues found and fixed during verification

| Issue | Fix |
|---|---|
| Home process serpentine: line ran through step titles | Re-laid out so guide lines run between step bands and medallions sit on the U-turns (as in the reference) |
| Service illustration badge overlapped the "01 / 08" counter | Badges moved to the opposite corner |
| Footer product column too narrow (badges wrapped names) | Explicit column tracks |
| FAQ first item not open after async load | Default-open is derived once FAQs arrive |
| Contact FAQ heading read "questions. questions." | Fallback highlight only when the CMS has no title |
| Careers intro said "no open positions" while one was listed | Empty-state copy shown only when there are no openings |
| "Remote · Remote" duplicate facts; duplicate React key warning | Facts de-duplicated |
| Our Work arc end chips touched the spotlight card | Spacing added |

## Mobile specifics checked

- Capsule navbar: menu button, focus-trapped dropdown, CTA "Start a Project", Escape and outside
  click close it (also covered by Playwright).
- Our Work uses a horizontal chip selector above the spotlight on small screens; nothing sticky
  overlaps the cards.
- The process section switches to vertical cards below `md`; the services list shows an
  illustration per card below `lg`.
- Forms are single-column with full-width submit; chips wrap.

## Contrast audit (WCAG AA)

A scratchpad script (`contrast.cjs`) walks every visible text node, resolves its effective solid
background (alpha-blended up the tree), and checks 4.5:1 for normal text and 3:1 for large text.

- First run: **1 failure.** The home hero subtitle (`#64748B` on `#EAE8E4`) measured 3.89:1. It now
  uses `#475569` (6.6:1).
- Final run on all routes: **0 failures.**
- Limitation: text on gradients or images is skipped by the script. Those cases were checked by
  hand against the computed colours:
  - white on the button gradient `#0077B6→#005E92`: ≥ 4.9:1;
  - gradient headline text: ≥ 3:1, large text only;
  - white or `#CBD5E1` on navy `#0B132B` cards: ≥ 11:1.
- UI boundaries: inputs and inquiry chips use `#7C8BA0` (3.5:1). Filter toggle buttons are
  identified by their text label and pressed state (`aria-pressed`) and by a dark fill when active.

## Not verified

- Real assistive-technology testing (NVDA/VoiceOver) was not performed. ARIA patterns follow the
  APG and are unit-tested where practical.
- Safari/WebKit and Firefox were not tested (Chromium only).
