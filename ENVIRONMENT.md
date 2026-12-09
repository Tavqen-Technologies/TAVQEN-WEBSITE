# Environment variables

The backend reads variables from the process environment and, if present, `backend/.env` (template: `backend/.env.example`). Never commit `.env`.

## Core

| Variable | Default | Production |
| --- | --- | --- |
| `DJANGO_ENV` | `development` | `production` — enables secure cookies, HTTPS redirect, HSTS, file logging |
| `DJANGO_DEBUG` | `true` in development, `false` in production | `false` |
| `DJANGO_SECRET_KEY` | dev placeholder | **required** (startup fails without it) |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1,testserver` | `example.com` |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `http://localhost:5173,…` | `https://example.com` |
| `SITE_URL` | `http://localhost:5173` | `https://example.com` (sitemap, canonical URLs, email links) |
| `DJANGO_TIME_ZONE` | `UTC` | |
| `CORS_ALLOWED_ORIGINS` | empty | only if the frontend is on another origin (not needed with the provided Nginx setup) |
| `SESSION_COOKIE_AGE` | `43200` (12 h) | |

## Security (production)

| Variable | Default |
| --- | --- |
| `DJANGO_SECURE_SSL_REDIRECT` | `true` |
| `DJANGO_HSTS_SECONDS` | `2592000` (30 days — raise to 31536000 once HTTPS is stable) |
| `DJANGO_HSTS_INCLUDE_SUBDOMAINS` | `false` — enable only if *every* subdomain serves HTTPS |
| `DJANGO_HSTS_PRELOAD` | `false` |
| `DJANGO_USE_X_FORWARDED_HOST` | `false` |

## Storage

| Variable | Default | Production suggestion |
| --- | --- | --- |
| `SQLITE_PATH` | `backend/db.sqlite3` | `/srv/tavqen/data/db.sqlite3` |
| `SQLITE_TIMEOUT` | `20` | |
| `MEDIA_ROOT` | `backend/media` | `/srv/tavqen/media` |
| `PRIVATE_MEDIA_ROOT` | `backend/private_media` | `/srv/tavqen/private_media` (never web-served) |
| `STATIC_ROOT` | `backend/staticfiles` | `/srv/tavqen/static` |
| `FRONTEND_DIST` | `../website/dist` | `/srv/tavqen/app/website/dist` |
| `MEDIA_MAX_IMAGE_BYTES` | `10485760` | |
| `RESUME_MAX_BYTES` | `5242880` | |

## Email (optional)

Setup, DNS plan and operations: [docs/EMAIL.md](docs/EMAIL.md). With no provider configured nothing is sent, each attempt is logged as `skipped`, and everything else works (submissions are still stored).

| Variable | Default |
| --- | --- |
| `EMAIL_PROVIDER` | empty → `smtp` if `EMAIL_HOST` is set, else `none`. Values: `gmail` (current plan), `ses`, `smtp`, `console`, `none` |
| `EMAIL_HOST_USER` / `EMAIL_HOST_PASSWORD` | `gmail`: the Gmail address and a 16-letter Google app password (never the account password) |
| `EMAIL_DAILY_LIMIT` | `300` with `gmail`, otherwise `0` (no limit) |
| `AWS_SES_REGION` | empty. SES credentials come from the EC2 instance role, never from this file |
| `SES_CONFIGURATION_SET` | empty |
| `SES_SNS_TOPIC_ARN` | empty → the delivery webhook answers 404 |
| `EMAIL_REPLY_TO` | empty |
| `EMAIL_MAX_ATTACHMENT_BYTES` | `7340032` |
| `PASSWORD_RESET_TIMEOUT` | `7200` (seconds) |
| `NUM_PROXIES` | `1` in production (trusted proxies in front of the app; used for rate limiting) |
| `CACHE_DIR` | empty → per-process memory cache. Set in production so rate limits are shared by all workers |
| `EMAIL_HOST` | empty (SMTP only) |
| `EMAIL_PORT` | `587` |
| `EMAIL_HOST_USER` / `EMAIL_HOST_PASSWORD` | |
| `EMAIL_USE_TLS` / `EMAIL_USE_SSL` | `true` / `false` |
| `DEFAULT_FROM_EMAIL` | `Tavqen Technology <no-reply@localhost>` |
| `NOTIFY_EMAILS` | empty → falls back to Site settings contact/careers email |

## Rate limits

`THROTTLE_ANON` (600/hour), `THROTTLE_USER` (5000/hour), `THROTTLE_SUBMISSIONS` (10/hour), `THROTTLE_LOGIN` (10/hour), `THROTTLE_PASSWORD_RESET` (5/hour). Throttle state uses the local-memory cache, i.e. it is per Gunicorn worker; Nginx `limit_req` (see `deploy/nginx`) provides a global limit in front.

## Client Portal

All optional; see `docs/CLIENT_PORTAL.md`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `CLIENT_PORTAL_URL` | `SITE_URL` | Public origin used in invitation and password-reset links (`<url>/client/...`) |
| `CLIENT_INVITATION_EXPIRY_HOURS` | `48` | How long an invitation link stays valid |
| `CLIENT_DOCUMENT_MAX_BYTES` | `10485760` (10 MB) | Max staff document upload. Keep below nginx `client_max_body_size` (12m) |
| `CLIENT_ATTACHMENT_MAX_BYTES` | `5242880` (5 MB) | Max support attachment |
| `THROTTLE_CLIENT_LOGIN` | `10/hour` | Client sign-in attempts per IP |
| `THROTTLE_CLIENT_INVITATION` | `20/hour` | Invitation verify/accept per IP |
| `THROTTLE_CLIENT_PASSWORD_RESET` | `5/hour` | Client password-reset requests per IP |
| `THROTTLE_CLIENT_INVITE_SEND` | `30/hour` | Invitations sent/resent per IP (staff and owners) |

Invitation, notification and reset emails use the existing SMTP settings (`EMAIL_HOST` …). Without SMTP nothing is sent: invitations are marked “Email not configured” and staff see the single-use link once, to share manually.

## Lead management (CRM)

| Variable | Default | Notes |
| --- | --- | --- |
| `CRM_TIME_ZONE` | `Asia/Kolkata` | Business time zone for CRM dates ("today", overdue follow-ups). Timestamps are stored in UTC; `DJANGO_TIME_ZONE` is not affected |
| `THROTTLE_PROPOSAL_ACCESS` | `120/hour` | Opening a client proposal link / PDF, per IP |
| `THROTTLE_PROPOSAL_RESPONSE` | `20/hour` | Client accept / reject / comment, per IP |
| `THROTTLE_PROPOSAL_SEND` | `60/hour` | Staff sending or resending proposal emails, per IP |

See `docs/CRM_AND_PROPOSALS.md`. Proposal PDFs are stored under `PRIVATE_MEDIA_ROOT/proposals/`.

## Logging

`LOG_LEVEL` (`INFO`), `LOG_TO_FILE` (`true` in production), `LOG_DIR` (`backend/logs`; production `/srv/tavqen/logs`) — rotating 10 MB × 5.

## Gunicorn (`deploy/gunicorn.conf.py`)

`GUNICORN_BIND` (`127.0.0.1:8000`), `GUNICORN_WORKERS` (≤3), `GUNICORN_THREADS` (4), `GUNICORN_ACCESS_LOG`, `GUNICORN_ERROR_LOG`, `GUNICORN_LOG_LEVEL`.

## Frontend (build time)

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE` | `/api/v1` | API base path |
| `VITE_BACKEND_URL` | `http://127.0.0.1:8000` | dev/preview proxy target only |

## Management commands

- `create_admin --email E [--role SUPER_ADMIN|ADMIN|EDITOR] [--no-input]` — with `--no-input` reads `DJANGO_ADMIN_PASSWORD`.
- `backup_db [--dest DIR] [--keep N] [--no-compress]`
- `seed_site`
