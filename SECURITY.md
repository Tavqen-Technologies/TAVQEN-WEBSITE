# Security

## Authentication
- Django session authentication for the CMS (HTTP-only `tavqen_session` cookie, `SameSite=Lax`, `Secure` in production, 12 h lifetime).
- CSRF enforced on every authenticated unsafe request and on **login** (prevents login CSRF). The SPA reads the `csrftoken` cookie and sends `X-CSRFToken`.
- Passwords: Django PBKDF2 hashing; validators — minimum 10 characters, not similar to user attributes, not common, not purely numeric.
- Login throttled per IP (10/hour default, plus Nginx `limit_req`); failures recorded in the audit log; inactive users and non-CMS accounts are rejected with a generic message.
- Password reset uses Django's signed, single-use, time-limited tokens; the request endpoint always returns 202 (no account enumeration). The reset link is only logged to the console in development when SMTP is not configured — never in production.
- No hardcoded credentials. The first administrator is created with `manage.py create_admin` (interactive prompt or `DJANGO_ADMIN_PASSWORD` env with `--no-input`).

## Authorisation
- Roles `SUPER_ADMIN`, `ADMIN`, `EDITOR`, enforced in DRF permission classes and the CMS base viewset (see ARCHITECTURE.md → Roles). The React UI hides actions but is never relied upon; the test suites verify the API returns 403.
- Public endpoints return only `status=published` records; draft preview requires a CMS session.
- Inquiries, applications, résumés and the audit log are admin-only. Writable fields on submissions are limited to `status` and `internal_notes`.
- Users cannot change their own role, deactivate or delete themselves. Only super admins can use Django's built-in admin (`is_staff` is derived from role).

## Uploads
- **Images**: extension allow-list (JPG/PNG/WebP/GIF — SVG rejected), declared MIME must match, Pillow structural verification and full decode, decoded format must match the extension, 10 MB limit, decompression-bomb pixel limit, re-encoded to WebP (strips EXIF/GPS metadata), downscaled to 2560 px, random UUID filenames.
- **Résumés**: PDF/DOC/DOCX only, MIME + magic-byte check, 5 MB limit, random filenames, stored in `PRIVATE_MEDIA_ROOT` outside the web root, downloadable only via the admin endpoint (`no-store`, `attachment`, `nosniff`).
- Nginx denies script/HTML/SVG execution under `/media/`; upload body capped at 12 MB.

## Forms & abuse
- Server-side validation (DRF serializers) mirrors client validation (Zod).
- Honeypot field; filled submissions receive a success response and are discarded.
- Per-IP throttling in Django + Nginx rate limiting.
- User-supplied URLs are restricted to http(s) (navigation items additionally allow internal paths and `mailto:`; `javascript:` rejected). External links rendered with `rel="noopener noreferrer"` (`nofollow` for submitted URLs in the CMS).
- React escapes all rendered content; no `dangerouslySetInnerHTML` is used. Server-rendered meta tags are HTML-escaped.

## Transport & headers (production)
- HTTPS redirect, HSTS (30 days default; configurable), secure cookies, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy`, Permissions-Policy and a Content-Security-Policy (`script-src 'self'`) in Nginx.
- `DJANGO_SECRET_KEY` is mandatory in production (startup fails otherwise). `DEBUG` defaults to off in production; the browsable API is only enabled with `DEBUG`.

## Data protection
- SQLite file `640`, directories `750`, backups `600`, `.env` `600`; systemd unit runs as an unprivileged user with `ProtectSystem=strict` and explicit writable paths.
- Audit log of content writes, publication changes, logins, failed logins, logouts and password changes (actor, IP, changed fields).
- SMTP credentials only in the environment, never in the repository or API responses.

## Verification performed
- 64 backend tests (permissions, draft visibility, throttling, upload validation, CSRF on login, confidential endpoints).
- E2E tests check editor restrictions directly against the API.
- `manage.py check --deploy` with production settings: only the two intentional HSTS opt-in warnings.

## Known limitations / recommendations
- DRF throttle counters live in per-process memory; Nginx limits are the global backstop. Use a shared cache (e.g. Redis) if stricter global limits are needed.
- No 2FA for CMS accounts yet — recommended next step for super admins.
- Résumé files are type-checked but not antivirus-scanned; consider ClamAV if volume grows.
- Run `pip-audit` and `npm audit` periodically (`npm install` reported 0 vulnerabilities at build time).

Report vulnerabilities privately to the site's contact email.
