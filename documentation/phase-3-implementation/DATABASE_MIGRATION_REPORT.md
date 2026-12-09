# Database Migration Report

**Database:** the local development SQLite DB `backend/db.sqlite3` (WAL), as approved. No
production database or credentials were used. The DB was not reset or replaced.

## Migrations

| Migration | Kind |
|---|---|
| `careers/0002_jobopening_code_jobopening_compensation_and_more` | Add columns |
| `cms/0004_navigationitem_badge_pagecontent_hero_highlight_and_more` | Add columns + `cms_sectionmedia` table |
| `inquiries/0002_projectinquiry_services_and_more` | Add `services` column; choice change |
| `products/0002_product_stats` | Add column |
| `projects/0002_project_accent_color_project_impact_and_more` | Add columns |
| `services/0002_service_badge_service_challenge_service_cta_label_and_more` | Add columns + M2M table |
| `crm/0004_alter_lead_service_interest` | Choices only, no SQL |
| `proposals/0002_alter_proposaltemplate_service_type` | Choices only, no SQL |

All new columns have defaults (empty string or empty list), so existing rows needed no data migration.

## Procedure

1. **Backup.** Each backup was made with the SQLite online backup API, which includes WAL contents,
   and checked with `PRAGMA integrity_check` = `ok`.
2. **Rehearsal** on a scratch copy: migrate, then compare per-table row digests
   (`scratchpad/rowdigest.py`) before and after.
3. **Apply** to the dev DB and repeat the digest comparison.

## Verification (dev DB)

- All original rows identical (digest match per table).
- `PRAGMA integrity_check` = ok; `PRAGMA foreign_key_check` = 0 violations.
- Only additions: 1 content type and 4 permissions (`sectionmedia`), the new tables, and new
  default-valued columns.

## Content writes after migration (dev DB)

| Step | Effect | Backup taken before |
|---|---|---|
| `seed_site` | Sections 40 → 51 (11 redesign sections created; the original 40 identical); 10 redirects created | `pre-asset-import` |
| `import_design_assets` | 8 Tavqen PDF + 7 VPlayer screenshots, 4 home showcase images; empty product fields filled; lifecycle untouched | `pre-asset-import` |
| `apply_design_navigation` | 5 header items relabelled or reordered (URLs unchanged) | `pre-nav-labels` |

## Backups (`D:\Tavqen_Backups\`, not in Git)

- `tavqen-db.sqlite3.phase3-readiness-2026-11-30_161315.bak`
- `tavqen-db.sqlite3.pre-phase3-migration-2026-11-30_193349.bak`
- `tavqen-db.sqlite3.pre-asset-import-2026-11-30_194642.bak`
- `tavqen-db.sqlite3.pre-nav-labels-<timestamp>.bak`
- the media folder backup from the readiness phase

`backend/.gitignore` ignores `db.sqlite3.backup-*` and `*.bak`.

## Rollback

Restore the relevant `.bak` over `backend/db.sqlite3` with the server stopped. To undo the schema,
run `manage.py migrate <app> <previous>` for each app listed above. Every migration is reversible
(column and table drops).
