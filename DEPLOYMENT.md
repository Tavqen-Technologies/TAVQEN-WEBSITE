# Deployment (Ubuntu · Nginx · Gunicorn · Django · SQLite)

Status: **deployment-ready, not deployed.** Domain, server and credentials are placeholders (`example.com`). Nothing here has been run against a real server.

## Layout on the server

```
/srv/tavqen/
├── app/            git checkout (backend/, website/, deploy/)
├── data/           db.sqlite3 (+ -wal, -shm)       ← persistent disk, 750
├── media/          public uploads                  ← persistent
├── private_media/  résumés (never served by nginx) ← persistent
├── static/         collectstatic output
├── backups/        db/ and files/ archives
├── cache/          rate-limit counters shared by all workers
└── logs/
```

## 1. Server preparation

```bash
sudo apt update && sudo apt install -y python3 python3-venv nginx sqlite3 git curl certbot python3-certbot-nginx
# Node.js 20+ (e.g. NodeSource) for building the frontend
sudo adduser --system --group --home /srv/tavqen tavqen
sudo mkdir -p /srv/tavqen/{data,media,private_media,static,backups,logs,cache}
sudo chown -R tavqen:tavqen /srv/tavqen
sudo chmod 750 /srv/tavqen/{data,private_media,backups}
```

## 2. Code and dependencies

```bash
sudo -u tavqen git clone <repository-url> /srv/tavqen/app
cd /srv/tavqen/app/backend
sudo -u tavqen python3 -m venv .venv
sudo -u tavqen .venv/bin/pip install -r requirements.txt
cd ../website && sudo -u tavqen npm ci && sudo -u tavqen npm run build
sudo chmod +x /srv/tavqen/app/deploy/scripts/*.sh
```

## 3. Configuration — `/srv/tavqen/app/backend/.env` (mode 600)

```ini
DJANGO_ENV=production
DJANGO_SECRET_KEY=<python3 -c "import secrets;print(secrets.token_urlsafe(64))">
DJANGO_ALLOWED_HOSTS=example.com
DJANGO_CSRF_TRUSTED_ORIGINS=https://example.com
SITE_URL=https://example.com
SQLITE_PATH=/srv/tavqen/data/db.sqlite3
MEDIA_ROOT=/srv/tavqen/media
PRIVATE_MEDIA_ROOT=/srv/tavqen/private_media
STATIC_ROOT=/srv/tavqen/static
LOG_DIR=/srv/tavqen/logs
CACHE_DIR=/srv/tavqen/cache
NUM_PROXIES=1                     # 2 if a load balancer or CDN sits in front of nginx
# Email: see docs/EMAIL.md. Leave EMAIL_PROVIDER unset until the app password exists; nothing is sent meanwhile.
# EMAIL_PROVIDER=gmail
# EMAIL_HOST_USER=tavqentechnologies@gmail.com
# EMAIL_HOST_PASSWORD=<16-letter Google app password>
# DEFAULT_FROM_EMAIL=Tavqen Technology <tavqentechnologies@gmail.com>
# EMAIL_REPLY_TO=tavqentechnologies@gmail.com
# NOTIFY_EMAILS=tavqentechnologies@gmail.com
```
See [ENVIRONMENT.md](ENVIRONMENT.md) for all options.

## 4. Database, static files, first administrator

```bash
cd /srv/tavqen/app/backend
sudo -u tavqen .venv/bin/python manage.py migrate --noinput
sudo -u tavqen .venv/bin/python manage.py collectstatic --noinput
sudo -u tavqen .venv/bin/python manage.py seed_site
sudo -u tavqen .venv/bin/python manage.py create_admin --email owner@example.com   # prompts for password
sudo -u tavqen .venv/bin/python manage.py check --deploy
sudo -u tavqen chmod 640 /srv/tavqen/data/db.sqlite3
```

`check --deploy` reports two warnings by design (`SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD`); enable them via env only if all subdomains are HTTPS.

## 5. Gunicorn service

```bash
sudo cp /srv/tavqen/app/deploy/systemd/tavqen.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now tavqen
curl -s http://127.0.0.1:8000/api/v1/health/      # {"status":"ok","database":"ok"}
```

Gunicorn runs `gthread` with ≤3 workers × 4 threads — appropriate for SQLite (one writer at a time, WAL, busy timeout).

## 6. Nginx + HTTPS

```bash
sudo cp /srv/tavqen/app/deploy/nginx/tavqen-proxy.conf /etc/nginx/snippets/
sudo cp /srv/tavqen/app/deploy/nginx/tavqen.conf /etc/nginx/sites-available/tavqen
sudo sed -i 's/example.com/yourdomain.com/g' /etc/nginx/sites-available/tavqen
sudo ln -s /etc/nginx/sites-available/tavqen /etc/nginx/sites-enabled/
sudo mkdir -p /var/www/certbot
# Obtain the certificate first (temporarily comment out the 443 server blocks, or use --standalone)
sudo certbot certonly --webroot -w /var/www/certbot -d yourdomain.com -d www.yourdomain.com
sudo nginx -t && sudo systemctl reload nginx
```

The config serves hashed assets with immutable caching, `/media/` without script execution, never exposes `private_media`, adds security headers + CSP, rate-limits forms and login, and routes page URLs through Django so crawlers get per-page meta tags.

## 6b. CRM scheduled jobs

Follow-up reminder emails and proposal expiry run every 10 minutes (both idempotent):

```bash
sudo cp /srv/tavqen/app/deploy/systemd/tavqen-crm.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now tavqen-crm.timer
sudo systemctl start tavqen-crm.service && journalctl -u tavqen-crm --since -5min
```

Reminders need email to be configured ([docs/EMAIL.md](docs/EMAIL.md)); without it nothing is sent and due follow-ups still show on the Sales overview. PDF generation uses ReportLab (pure Python, in `requirements.txt`; no system packages).

## 7. Backups

```bash
sudo cp /srv/tavqen/app/deploy/systemd/tavqen-backup.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now tavqen-backup.timer
sudo systemctl start tavqen-backup.service && ls -l /srv/tavqen/backups/db
```

Nightly at ~02:30: consistent SQLite backup (online backup API + integrity check, 14 kept) and an archive of uploads. **Also copy `/srv/tavqen/backups` off the server.** Restore: `deploy/scripts/restore.sh <file>` — see [DATABASE.md](DATABASE.md#restore). Test a restore before launch and periodically.

## 8. Updating

```bash
sudo -u tavqen /srv/tavqen/app/deploy/scripts/deploy.sh
```
(backup → pull → deps → migrate → collectstatic → seed (non-destructive) → build → reload → health check). The `tavqen` user needs passwordless `sudo systemctl reload tavqen` or run the reload step manually.

### Rollback

Every deploy starts with a backup, so the previous state can always be restored.

```bash
cd /srv/tavqen/app
git log --oneline -5                       # find the last good commit
sudo -u tavqen git checkout <good-commit>
cd backend && sudo -u tavqen .venv/bin/pip install -q -r requirements.txt
cd ../website && sudo -u tavqen npm ci && sudo -u tavqen npm run build
sudo systemctl restart tavqen && curl -fsS http://127.0.0.1:8000/api/v1/health/
```

Migrations in this project only add tables and columns, so older code keeps running against a newer schema and the
database normally does **not** need to be rolled back. Only if the data itself is wrong: restore the backup taken at
the start of the deploy with `deploy/scripts/restore.sh` (it keeps a copy of the database it replaces). Anything
entered after that backup is lost, so decide that deliberately.

## 9. Monitoring & logs

- Every request has an id (`X-Request-ID` response header). The same id is on each application log line and on the
  emails that request sent (`/admin/email-log`).
- Email: `/admin/email-log` shows failures and bounces; see [docs/EMAIL.md](docs/EMAIL.md) for the CloudWatch alarms.

- Health: `GET /api/v1/health/` (returns 503 if the DB is unreachable) — point an uptime monitor at it.
- App logs: `/srv/tavqen/logs/tavqen.log` (rotating); `journalctl -u tavqen`; Nginx logs in `/var/log/nginx/`.
- Watch disk space and `database is locked` warnings (signal to revisit worker count or migrate to PostgreSQL).

## Launch checklist

- [ ] Real domain in Nginx, `.env`, `SITE_URL`; certificate issued
- [ ] Strong `DJANGO_SECRET_KEY`; `.env` mode 600
- [ ] Super admin created; additional admins/editors invited from the CMS
- [ ] Site settings filled (contact email, social links, default social image)
- [ ] Privacy policy & terms written, published, and their footer links activated (Navigation → legal)
- [ ] Email: 2-Step Verification on, app password created and stored only in `.env`, test messages to your own mailboxes pass SPF/DKIM/DMARC ([docs/EMAIL.md](docs/EMAIL.md))
- [ ] Site settings contact email is `tavqentechnologies@gmail.com`
- [ ] Proposal settings: registration and tax fields left empty (the business is not registered); payment terms and terms and conditions written and reviewed
- [ ] Security group: only 80 and 443 public; SSH restricted to known addresses; port 8000 not reachable from outside
- [ ] Backup timer enabled, off-site copy configured, restore tested
- [ ] `python manage.py check --deploy` clean (except intentional HSTS warnings)
