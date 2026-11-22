# Database

SQLite is the **current** database for development and initial production. All access goes through the Django ORM; no SQLite-specific SQL exists in application code, so a future move to PostgreSQL is a configuration and data-migration task, not a rewrite.

## Configuration

`backend/config/settings.py`:

```python
DATABASES = {"default": {
    "ENGINE": "django.db.backends.sqlite3",
    "NAME": SQLITE_PATH,                      # env SQLITE_PATH, default backend/db.sqlite3
    "OPTIONS": {
        "timeout": 20,                        # wait for locks instead of failing
        "transaction_mode": "IMMEDIATE",      # take the write lock at BEGIN (avoids lock-upgrade deadlocks)
        "init_command": "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; "
                        "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=20000;",
    },
    "TEST": {"NAME": None},                   # tests use an isolated in-memory database
}}
```

WAL lets readers proceed during a write; with few Gunicorn workers and a low write volume (CMS edits, form submissions) this is comfortably within SQLite's limits.

## Initialisation

```bash
cd backend
python manage.py migrate        # create / upgrade schema
python manage.py seed_site      # idempotent: never overwrites or resurrects admin content
python manage.py create_admin --email you@example.com
```

`seed_site` creates page records and section definitions by key only when missing, and list content (navigation, services, FAQs, categories, product candidates as drafts, legal drafts) only when that table is empty.

## Models

| App | Model | Notes |
| --- | --- | --- |
| accounts | `User` | email login, `role` (indexed), unique email |
| audit | `AuditLog` | actor, action, resource, object, changes (JSON), IP; index on (resource, object_id) |
| media_library | `MediaAsset` | WebP-optimised image, alt text, caption, dimensions, size, MIME |
| cms | `SiteSettings` | singleton (pk=1) |
| cms | `NavigationItem` | header / footer / legal; index (location, is_active, display_order) |
| cms | `PageContent` | one per public page, unique `key`, hero + SEO, publishable |
| cms | `PageSection` | FK page; **unique (page, key)** |
| cms | `FAQ`, `LegalPage`, `SEOSettings` | legal unique slug; SEO unique path |
| services | `Service` | M2M → Project (related projects) |
| products | `ProductCategory`, `Product`, `ProductScreenshot`, `ProductUpdate` | product lifecycle separate from publication status; symmetrical related products; **unique (product, media)** screenshots |
| projects | `ProjectCategory`, `Project`, `ProjectImage`, `CaseStudy` | case study one-to-one; **unique (project, media)** |
| team | `TeamMember` | |
| careers | `JobOpening`, `JobApplication` | résumé in private storage; application keeps position title even if opening deleted (FK `SET_NULL`) |
| inquiries | `ProjectInquiry` | covers project / general / collaboration messages (one inbox) — fulfils the brief's `ContactMessage` role |

Shared abstractions (`apps/core/models.py`): timestamps (indexed `created_at`), `status` draft/published/archived (indexed) with `published_at`, `display_order` (indexed), `created_by/updated_by`, unique auto-slugs, SEO fields. JSON list fields are validated (strings, links with http(s) URLs only, `{title, description}` items).

Transactions: every CMS write and its audit entry share a transaction; gallery replacement is atomic; submissions commit before notifications are sent.

## Migrations

```bash
python manage.py makemigrations          # after model changes
python manage.py migrate
python manage.py makemigrations --check --dry-run   # CI guard (also covered by the test suite)
```

Migrations are portable (no environment paths are embedded — the private storage is referenced by a callable).

## Backups

**Never copy the live `.sqlite3` file while the app is running** (WAL contents may be missing). Use:

```bash
python manage.py backup_db --dest /srv/tavqen/backups/db --keep 14
```

It uses SQLite's online backup API (consistent while serving traffic), runs `PRAGMA integrity_check` on the copy, gzips it with `0600` permissions and prunes old copies. `deploy/scripts/backup.sh` adds a tarball of `media/` and `private_media/`; `deploy/systemd/tavqen-backup.timer` runs it nightly. Copy backups off-server (restic/rclone to object storage).

## Restore

```bash
sudo -u tavqen /srv/tavqen/app/deploy/scripts/restore.sh /srv/tavqen/backups/db/tavqen-<stamp>.sqlite3.gz
```

The script verifies integrity, stops the service, keeps the current DB as `*.pre-restore-<stamp>`, installs the backup, restarts and calls the health check. **Test restores regularly** on a staging copy: restore, run `python manage.py check`, open the CMS, confirm recent content.

## Production storage rules

- Keep the DB on persistent local disk (e.g. `/srv/tavqen/data/db.sqlite3`), never on ephemeral/container storage or network filesystems (NFS/SMB break SQLite locking).
- Directory owned by the service user, mode `750`; DB file `640`. The directory must be writable (SQLite creates `-wal`/`-shm` files beside it).
- Keep Gunicorn workers low (default ≤3, threads for concurrency).
- Monitor disk space and the size of `db.sqlite3-wal`.

## When to move to PostgreSQL

Consider migrating if you see sustained write contention (`database is locked` errors in logs), need multiple application servers, need read replicas / point-in-time recovery, or the DB grows to many GB with heavy concurrent writes.

### Migration steps

1. Provision PostgreSQL; `pip install "psycopg[binary]"`.
2. Make `DATABASES` read `DATABASE_URL` / `POSTGRES_*` env vars (only `settings.py` changes).
3. With the site in maintenance mode: `python manage.py dumpdata --natural-foreign --natural-primary -e contenttypes -e auth.permission -e sessions --indent 2 > data.json`
4. Point settings at PostgreSQL, `python manage.py migrate`, then `python manage.py loaddata data.json`.
5. Reset sequences: `python manage.py sqlsequencereset accounts audit media_library cms services products projects team careers inquiries | python manage.py dbshell`
6. Run the test suite against PostgreSQL, verify the CMS, then switch traffic. Media files are unaffected.
