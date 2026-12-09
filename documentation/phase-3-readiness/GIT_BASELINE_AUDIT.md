# Git Baseline Audit

**Audit date:** 2026-11-30 · **Repository:** `D:\Tavqen_Website\tevqen_website\TAVQEN-WEBSITE`
**Rules followed:** nothing was staged, committed, discarded, reset, stashed, reverted or overwritten; Git configuration and history untouched. All commands were read-only (`status`, `diff`, `log`, `ls-files`, `ls-tree`, `branch`, `rev-parse`, `remote -v`).

---

## 1. Repository state

| Item | Value |
|---|---|
| Current branch | `main` (only local branch) |
| HEAD | `9e20eef3d04e791270c04fd097a85e0b65b3c0c8` — "Alll done 2" |
| History | `1c71508` Initial commit → `7e5489f` Alll done → `9e20eef` Alll done 2 |
| Remote | `origin` → `https://github.com/Tavqen-Technologies/TAVQEN-WEBSITE.git` |
| `origin/main` (last fetched) | `9e20eef` — identical to HEAD (all local commits are pushed) |
| Staged changes | **None** |
| Unstaged modifications | **48 files** (+1,173 / −621 lines) |
| Deleted files | **None** |
| Renamed files | **None** |
| Untracked paths | 45 entries in `git status` (expanding to **281 files**, incl. 20 Phase 2 docs) |
| Stashes | None |
| `core.autocrlf` | `true` (Git prints "LF will be replaced by CRLF" warnings for 36 files; cosmetic, no content risk) |

## 2. Modified tracked files (48), grouped by feature

`+/−` = lines added/removed (`git diff --numstat`).

### 2.1 Team roles & staff permissions (completed feature)
| File | +/− | Change |
|---|---|---|
| `backend/apps/accounts/models.py` | +14/−0 | New roles (`SEO_TEAM`, `SALES_TEAM`, `CONTENT_TEAM`, `SUPPORT_TEAM`, `CLIENT`), `extra_permissions` JSON |
| `backend/apps/accounts/serializers.py` | +67/−10 | Staff permission grants in user serializers |
| `backend/apps/accounts/views.py` | +38/−9 | Staff management endpoints |
| `backend/apps/core/permissions.py` | +20/−50 | Now delegates to new `core/access.py` |
| `backend/apps/core/viewsets.py` | +16/−9 | `ResourcePermission` per resource/action |
| `backend/apps/careers/views.py`, `inquiries/views.py`, `media_library/views.py`, `products/views.py`, `projects/views.py`, `services/views.py`, `team/views.py` | small | `permission_resource` declarations; inquiries also creates CRM leads |
| `website/src/admin/auth.tsx` | +31/−3 | `can()` permission checks |
| `website/src/admin/pages/ResourceEditPage.tsx`, `ResourceListPage.tsx`, `MediaLibraryPage.tsx`, `PagesEditor.tsx`, `resources.ts` | small | Permission-aware UI |
| Untracked companions | | `accounts/migrations/0002`, `0003`, `core/access.py`, `core/test_access.py`, `website/src/admin/access.ts`, `admin/pages/StaffPage.tsx`, `src/test/grants.ts`, `src/test/team-permissions.test.tsx`, `docs/STAFF_PERMISSIONS.md` |

### 2.2 SEO module (completed feature)
| File | +/− | Change |
|---|---|---|
| `backend/apps/cms/models.py` | +87/−7 | `SEOSettings` workflow fields + `live` snapshot |
| `backend/apps/cms/views.py` | +73/−32 | Legacy SEO endpoint publishes snapshots; dashboard permissions |
| `backend/config/seo_views.py` | +98/−122 | Server tags via `apps.seo.engine`; 404/410 handling; GA/verification |
| `backend/config/api_urls.py` | +14/−0 | `seo/resolve/`, `admin/seo/`, CRM, proposals, client routes |
| `backend/config/settings.py` | +43/−0 | Apps `seo`, `client_portal`, `crm`, `proposals`; `RedirectMiddleware`; portal/CRM/proposal settings and throttles; schema enum names |
| `backend/apps/media_library/models.py`, `serializers.py` | +3, +7/−1 | `is_decorative` |
| `website/index.html` | +5/−5 | `data-seo="server"` markers |
| `website/src/components/layout/Seo.tsx` | +82/−13 | Uses `/seo/resolve/`, removes server copies |
| `website/src/pages/public/HomePage.tsx`, `JobDetailPage.tsx`, `ProductDetailPage.tsx` | −1, −11, +1/−2 | Removed obsolete `jsonLd` prop (JSON-LD now from engine) |
| `website/src/components/ui/Icon.tsx`, `Modal.tsx` | +7, +26/−11 | Icons and modal used by SEO/CRM screens |
| Untracked companions | | `backend/apps/seo/**` (incl. migrations 0001, 0002, tests), `cms/migrations/0003_page_seo_workflow.py`, `media_library/migrations/0002_mediaasset_is_decorative.py`, `website/src/admin/seo/**`, `src/test/seo.test.tsx`, `e2e/seo-workflow.spec.ts`, `docs/SEO_ENGINE_USER_MANUAL.*`, `docs/images/seo-manual/**`, `docs/tools/build_seo_manual_pdf.py` |

### 2.3 CRM, proposals, client portal (completed features, mutually dependent)
| File | +/− | Change |
|---|---|---|
| `backend/apps/inquiries/serializers.py`, `views.py` | +5/−1, +12/−6 | `source_context` hint; CRM lead creation on submit |
| `backend/requirements.txt` | +1 | `reportlab==5.1.0` (proposal/invoice PDFs) |
| `backend/.env.example` | +15 | Commented portal/CRM/proposal settings (no values; no secrets) |
| `deploy/nginx/tavqen.conf` | +4 | Rate limit + noindex for `/api/v1/proposal-access/` |
| `website/src/App.tsx` | +26 | `/client/*`, `/proposal/:token` routes |
| `website/src/admin/AdminApp.tsx`, `AdminLayout.tsx`, `pages/AdminPages.tsx` | +73/−22, +172/−44, +26/−181 | CMS routes and sidebar for CRM, proposals, clients, SEO, staff |
| `website/src/components/layout/Navbar.tsx` | +34/−21 | (layout/permissions adjustments) |
| `website/e2e/admin.spec.ts`, `start-backend.mjs` | +7/−2, +2 | Test updates (portal throttles) |
| `website/src/test/app.test.tsx` | +8/−4 | Test updates |
| Untracked companions | | `backend/apps/crm/**`, `backend/apps/proposals/**`, `backend/apps/client_portal/**` (11 migrations in total across the three apps, tests, email templates, management commands), `deploy/systemd/tavqen-crm.service|.timer`, `website/src/admin/crm/**`, `admin/proposals/**`, `admin/clients/**`, `website/src/client/**`, `components/proposal/ProposalDocument.tsx`, `pages/public/ProposalViewPage.tsx`, `e2e/crm.spec.ts`, `e2e/client-portal.spec.ts`, `playwright.preview.config.ts`, `src/test/crm.test.tsx`, `client-portal.test.tsx`, `docs/CRM_AND_PROPOSALS.md`, `docs/CLIENT_PORTAL.md` |

### 2.4 Documentation
`DEPLOYMENT.md` (+12), `ENVIRONMENT.md` (+28), `TESTING.md` (+22), `backend/apps/core/tests.py` (+11/−2), plus untracked `docs/FEATURES.md`.

### 2.5 Completeness assessment
| Evidence | Result |
|---|---|
| Migration consistency (`makemigrations --check --dry-run`, run on a scratch DB copy) | **No changes detected** — models and migrations agree |
| Pending migrations on the selected DB (`migrate --plan`, scratch copy) | **None** — all 24 migration files already applied to `backend/db.sqlite3` |
| Django tests (217) | All pass — covers accounts/access, SEO, CRM, proposals, client portal, core |
| Frontend type check / lint / unit tests / build | Pass (1 intermittent unit test — see `TEST_BASELINE_REPORT.md`) |
| `TODO`/`FIXME`/`debugger`/stray `console.log`/`print` in changed code | None (only a legitimate `print` in the PDF build script and `window.print()` in the portal) |
| Cross-references | Modified files import the untracked modules (e.g. `inquiries/views.py` → `apps.crm.services`; `App.tsx` → `client/ClientApp`) — **HEAD alone does not run**; the working tree is the only consistent state |

**Conclusion:** the 48 modified files and the untracked code form **one consistent, completed body of work** (team permissions + SEO module + CRM + proposals + client portal). No incomplete feature was detected. They are tightly coupled (see §4), so they belong in a single baseline commit.

## 3. Untracked files — classification

| Category | Paths | Files | Commit? |
|---|---|---|---|
| Application code, migrations, tests, templates | `backend/apps/{seo,crm,proposals,client_portal}/**`, `backend/apps/core/{access,test_access}.py`, 13 migrations, `website/src/{admin/{seo,crm,clients,proposals,access.ts,pages/StaffPage.tsx},client/**,components/proposal/**,pages/public/ProposalViewPage.tsx,test/*}` | ~170 | **Yes** (baseline) |
| E2E & tooling config | `website/e2e/{crm,client-portal,seo-workflow}.spec.ts`, `website/playwright.preview.config.ts`, `docs/tools/build_seo_manual_pdf.py` | 5 | Yes |
| Deployment units | `deploy/systemd/tavqen-crm.service`, `.timer` | 2 | Yes (deployment files already tracked; no secrets) |
| Markdown docs | `docs/{FEATURES,CLIENT_PORTAL,CRM_AND_PROPOSALS,STAFF_PERMISSIONS,SEO_ENGINE_USER_MANUAL}.md` | 5 | Yes |
| Manual screenshots | `docs/images/seo-manual/*.png` (49 images, **13 MB**) | 49 | Yes (referenced by the manual; show a `@tavqen.test` training account only) — or Git LFS (owner choice) |
| Generated PDF | `docs/SEO_ENGINE_USER_MANUAL.pdf` (**15 MB**, generated by `docs/tools/build_seo_manual_pdf.py`) | 1 | **Recommend exclude** (regenerable build artifact) unless owner wants it versioned (prefer LFS) |
| Phase documentation | `documentation/phase-2-analysis/*` (20), `documentation/phase-3-readiness/*` | 28 | Yes (separate commit) |
| **Database backups** | `backend/db.sqlite3.backup-2026-11-2{3,4,5}-*` (7 files, 0.9–2.0 MB each) | 7 | **NEVER** — contain password hashes, sessions, inquiries, client-portal records |

## 4. Coupling (why one baseline commit)

- Migrations: `crm/0001` depends on `client_portal/0001`; `proposals/0001` depends on `crm/0003`; `seo/0001` and `cms/0003` depend on `media_library/0002`.
- Imports: `client_portal/pdf.py` → `proposals.pdf`; `proposals/*` → `crm.*` and `client_portal.services`; `crm/*` → `client_portal.models`; modified `inquiries/views.py` → `crm.services`.
- Shared modified files mix hunks of all features: `config/settings.py`, `config/api_urls.py`, `website/src/App.tsx`, `admin/AdminApp.tsx`, `admin/AdminLayout.tsx`, `admin/pages/AdminPages.tsx`.

Splitting by feature would need hunk-level staging and would produce intermediate commits that do not import/migrate. Not recommended.

## 5. Potentially sensitive files

| Item | Status | Risk |
|---|---|---|
| `backend/.env` | Does not exist | — |
| `backend/.env.example` | Comments/placeholders only (verified diff) | None |
| `backend/db.sqlite3`, `-wal`, `-shm` | Ignored (`backend/.gitignore`: `db.sqlite3`, `db.sqlite3-*`) | Protected |
| **`backend/db.sqlite3.backup-*`** | **Not ignored** — pattern `db.sqlite3-*` does not match `db.sqlite3.backup-*` (dot vs dash); 7 untracked + **1 tracked** | **High** — `git add -A`/`git add .` would commit 7 more DB copies |
| **Tracked `backend/db.sqlite3.backup-2026-11-23-before-section-products`** | Committed in `9e20eef` and present on `origin/main` | **Critical** — contains 2 staff password hashes, 3 session rows, 2 inquiry submissions, 31 audit rows (counted read-only; values not extracted). Repository visibility on GitHub unknown |
| `backend/media/`, `backend/private_media/` (résumés, client documents) | Ignored | Protected |
| `backend/logs/`, `.venv/`, `node_modules/`, `website/dist/`, `e2e/.state/`, `playwright-report/`, `test-results/` | Ignored | Protected |
| Test fixtures with passwords (`Str0ng-Passw0rd!x`, `Client-Portal-Pass-42!`, e2e passwords) | In test files | None (test-only) |
| E-mail addresses in changes | Only `example.com` / `*.test` | None |
| `docs/images/seo-manual/*.png` | Spot-checked: training account `seo.training@tavqen.test`, local test content | Low |

## 6. Recommended commit strategy (for approval — **no commits made**)

Recommended: work on a safety branch, e.g. `baseline/pre-redesign`, then fast-forward or merge into `main` after review; tag the result (`pre-redesign-baseline`). Use explicit paths, **never `git add -A` / `git add .`**.

### Commit 0 (optional, recommended first) — ignore DB backups
- Change: `backend/.gitignore` add `db.sqlite3.backup-*` and `*.bak`.
- Optionally `git rm --cached backend/db.sqlite3.backup-2026-11-23-before-section-products` (stops tracking; file kept on disk; **history still contains it**).
- Message: `chore: stop tracking SQLite database backups`

### Commit 1 — Existing completed work baseline
Contents:
- All 48 modified files **except** `DEPLOYMENT.md`, `ENVIRONMENT.md`, `TESTING.md` (→ Commit 2).
- `backend/apps/{seo,crm,proposals,client_portal}/` (all files)
- `backend/apps/core/access.py`, `backend/apps/core/test_access.py`
- `backend/apps/accounts/migrations/0002_alter_user_role.py`, `0003_team_roles_and_extra_permissions.py`
- `backend/apps/cms/migrations/0003_page_seo_workflow.py`, `backend/apps/media_library/migrations/0002_mediaasset_is_decorative.py`
- `deploy/systemd/tavqen-crm.service`, `deploy/systemd/tavqen-crm.timer`
- `website/src/admin/{access.ts,clients/,crm/,proposals/,seo/,pages/StaffPage.tsx}`, `website/src/client/`, `website/src/components/proposal/`, `website/src/pages/public/ProposalViewPage.tsx`
- `website/src/test/{client-portal.test.tsx,crm.test.tsx,grants.ts,seo.test.tsx,team-permissions.test.tsx}`
- `website/e2e/{client-portal,crm,seo-workflow}.spec.ts`, `website/playwright.preview.config.ts`
- Message: `feat: baseline existing work — team permissions, SEO module, CRM, proposals, client portal`

### Commit 2 — Existing documentation
- `DEPLOYMENT.md`, `ENVIRONMENT.md`, `TESTING.md`, `docs/{FEATURES,CLIENT_PORTAL,CRM_AND_PROPOSALS,STAFF_PERMISSIONS,SEO_ENGINE_USER_MANUAL}.md`, `docs/images/seo-manual/`, `docs/tools/build_seo_manual_pdf.py`
- `docs/SEO_ENGINE_USER_MANUAL.pdf` **only if** the owner wants the 15 MB generated PDF versioned (else add `docs/*.pdf` to ignore or leave untracked)
- Message: `docs: SEO manual, CRM/proposals, client portal, staff permissions, features`

### Commit 3 — Redesign analysis documentation
- `documentation/phase-2-analysis/`, `documentation/phase-3-readiness/`
- Message: `docs: Phase 2 integration blueprint and Phase 3 readiness audit`

### Never commit
`backend/db.sqlite3.backup-*` (7 untracked), `backend/db.sqlite3*`, `.env`, `media/`, `private_media/`, `logs/`, build/test outputs.

### Verification after committing
`git status` shows only the 7 DB backups (or nothing after Commit 0); `git show --stat` per commit matches the lists above; re-run `manage.py test apps`, `makemigrations --check`, `npm run typecheck`, `npm test`.

## 7. Unresolved Git risks

| ID | Risk | Severity | Recommended action (needs owner approval) |
|---|---|---|---|
| G-1 | DB backup with password hashes/sessions/personal data is in pushed history (`origin/main`) | **Critical** | Rotate the passwords of the staff accounts present in that backup; invalidate sessions (they were local dev sessions, but treat as exposed); confirm GitHub repo is private; decide on history purge (`git filter-repo` + force-push — destructive, coordinated, explicit approval only) |
| G-2 | DB backup naming not ignored → accidental commit | High | Commit 0 |
| G-3 | All completed SEO/CRM/portal/proposals work exists only in the working tree | High | Commits 1–2 (then push to the remote for off-machine safety, with approval) |
| G-4 | 15 MB generated PDF + 13 MB images bloat history | Medium | Exclude PDF or use LFS |
| G-5 | Line-ending warnings (`autocrlf=true`, files stored with LF in working tree) | Low | No action needed; optionally add `.gitattributes` later (not part of this task) |
| G-6 | Commit messages so far are non-descriptive ("Alll done") | Low | Use descriptive messages from now on |
