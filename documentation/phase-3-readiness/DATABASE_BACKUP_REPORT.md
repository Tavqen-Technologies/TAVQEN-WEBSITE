# Database Backup Report

The selected development database is the local SQLite file. It contains **development/test records** (e.g. projects "pdf" and "vpn", a test LinkedIn URL, products with no content) and is **not** treated as verified production data. Nothing was reset, migrated, deleted or replaced.

---

## 1. Database identification

| Item | Value |
|---|---|
| Path | `D:\Tavqen_Website\tevqen_website\TAVQEN-WEBSITE\backend\db.sqlite3` (git-ignored) |
| Size | 2,035,712 bytes (497 pages × 4096) |
| SHA-256 (unchanged before/after all work) | `a94f4a089b063733c1a68ceb3025e586d675112cbe889a5686ca26c44cc9eb91` |
| SQLite library | 3.50.4 (Python 3.14.3 `sqlite3`) |
| Journal mode | WAL (set by Django `init_command`) |
| Active connections at backup time | None (no python/node/gunicorn processes running) |
| `-wal` / `-shm` before backup | Not present. A 0-byte `db.sqlite3-wal` and a 32 KB `db.sqlite3-shm` were created by SQLite when the file was opened read-only for the backup — normal WAL behaviour, git-ignored, no data |
| Schema | 81 tables (+ `sqlite_sequence`), 363 indexes |
| Integrity | `PRAGMA integrity_check` = `ok`; `PRAGMA foreign_key_check` = 0 violations |
| Migrations recorded | 42 rows in `django_migrations`; all 24 project migration files applied |
| Pending migrations | **None** (`migrate --plan` on a scratch copy: "No planned migration operations") |
| Model drift | **None** (`makemigrations --check --dry-run`: "No changes detected") |

## 2. Important records (counts; values not extracted)

| Area | Table | Rows |
|---|---|---|
| Pages | `cms_pagecontent` / `cms_pagesection` / `cms_sectionproduct` | 7 / 40 / 1 |
| Navigation & FAQ & legal | `cms_navigationitem` / `cms_faq` / `cms_legalpage` | 15 / 5 / 2 (drafts) |
| Settings | `cms_sitesettings` / `seo_seoglobalsettings` | 1 / 1 |
| SEO | `cms_seosettings` / `seo_redirectrule` / `seo_robotstxtversion` / `seo_seoissue` / `seo_seotask` | **0 / 0 / 0 / 0 / 0** |
| Services | `services_service` | 8 |
| Products | `products_product` / categories / screenshots / updates | 4 / 4 / 1 / 1 |
| Projects | `projects_project` / categories / images / case studies | 2 ("pdf", "vpn" — test data) / 5 / 2 / 1 |
| Careers | `careers_jobopening` / `careers_jobapplication` | 1 / 0 |
| Team | `team_teammember` | 1 |
| Media | `media_library_mediaasset` | 4 (no alt text) |
| Inbox | `inquiries_projectinquiry` | 3 |
| CRM | `crm_lead` / activities / status changes | 3 / 5 / 4 |
| Proposals | `proposals_proposal` (+ versions, phases, line items, template, settings) | 1 |
| Client portal | organizations / memberships / invitations / projects / invoices / payments / tickets / documents / notifications | 3 / 3 / 5 / 2 / 1 / 1 / 1 / 2 / 8 |
| Accounts | `accounts_user` (2 super admin, 1 editor, 3 client) / sessions | 6 / 8 |
| Audit | `audit_auditlog` | 97 |

### Key foreign-key relationships
`cms_pagesection → cms_pagecontent` (cascade); `cms_sectionproduct → section, product`; `services_service ↔ projects_project` (M2M); `products_product → productcategory`; `products_productscreenshot / projects_projectimage → mediaasset`; `careers_jobapplication → jobopening` (set null); `crm_lead → inquiries_projectinquiry`, `→ client_portal_clientorganization`; `proposals_proposal → crm_lead`; `client_portal_*` → organization/project/user; `cms_seosettings → mediaasset, accounts_user`; `*.created_by/updated_by → accounts_user` (set null). Details: `documentation/phase-2-analysis/DATABASE_AND_MODEL_ANALYSIS.md`.

## 3. Backup

| Item | Value |
|---|---|
| Method | Python `sqlite3.Connection.backup()` (SQLite Online Backup API) from a read-only source connection — consistent snapshot that accounts for WAL and concurrent connections |
| Location (outside the repository) | `D:\Tavqen_Backups\` (created; did not previously exist) |
| **Database backup file** | `D:\Tavqen_Backups\tavqen-db.sqlite3.phase3-readiness-2026-11-30_161315.bak` |
| Size | 2,035,712 bytes |
| Post-processing | WAL checkpoint (`TRUNCATE`) and `journal_mode=DELETE` applied **to the backup only**, so it is a single self-contained file (no `-wal`/`-shm` sidecars) |
| Final backup SHA-256 | `c7913693728407f1ae0a09a75b715bb374eb8ab4bb4fff78d34726a298beff9c` |
| Overwrite protection | Script refused to write if the target existed; timestamped name |

### Verification performed
| Check | Result |
|---|---|
| Opens read-only | ✅ |
| `PRAGMA integrity_check` | `ok` (before and after journal conversion) |
| `PRAGMA foreign_key_check` | 0 rows |
| Tables | 81 (+ `sqlite_sequence`) — same as source |
| Row counts per table vs source | **Identical for all 81 tables** |
| Migrations rows | 42 |
| Django can use it | ✅ `manage.py check`, `showmigrations`, `makemigrations --check`, `migrate --plan` run against a scratch copy of the backup |

### Media backup (referenced by the database)
| Folder | Files | Bytes | Verification |
|---|---|---|---|
| `D:\Tavqen_Backups\tavqen-media-phase3-readiness-2026-11-30_161315\media\` | 4 | 281,228 | SHA-256 of every file identical to source |
| `…\private_media\` (résumés, client documents, proposal PDFs — **confidential**) | 443 | 5,914,169 | SHA-256 of every file identical to source |

The backup folder contains personal data. Keep it out of Git, cloud sync and shared drives unless encrypted.

## 4. Restoration procedure

1. **Stop** every process using the database (Django `runserver`, Gunicorn, management commands, e2e servers).
2. **Preserve the current state first** (never overwrite blindly):
   ```
   mkdir D:\Tavqen_Backups\pre-restore-<timestamp>
   copy backend\db.sqlite3      D:\Tavqen_Backups\pre-restore-<timestamp>\
   copy backend\db.sqlite3-wal  D:\Tavqen_Backups\pre-restore-<timestamp>\   (if present)
   copy backend\db.sqlite3-shm  D:\Tavqen_Backups\pre-restore-<timestamp>\   (if present)
   ```
3. Remove `backend\db.sqlite3-wal` and `backend\db.sqlite3-shm` **after** they are preserved (stale WAL files must not be applied to the restored file).
4. Copy the backup into place:
   `copy D:\Tavqen_Backups\tavqen-db.sqlite3.phase3-readiness-2026-11-30_161315.bak backend\db.sqlite3`
5. Verify: `cd backend && .venv\Scripts\python.exe manage.py showmigrations` (all `[X]`), `manage.py check`, then start the server. Django re-enables WAL automatically on first connection.
6. Media (only if media also needs restoring): copy `…\tavqen-media-…\media\*` → `backend\media\` and `…\private_media\*` → `backend\private_media\` (preserve current folders first).
7. Note: restoring the database rolls back any migrations applied after the backup — after Phase 3 migrations, restore the code (Git) to the matching commit as well.

Alternative (existing tooling): `python manage.py backup_db --dest <dir>` (project command) for future backups; `deploy/scripts/restore.sh` documents the production procedure.

## 5. Not done (by rule)
No migrations run, no records deleted, no database replaced, no test data removed, no production data fabricated.
