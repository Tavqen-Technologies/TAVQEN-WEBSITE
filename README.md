# Tavqen Technology — Website & CMS

The official website of Tavqen Technology: a pure light, white-canvas, 3D-enhanced public site (Ocean Blue and Electric Cyan as accents) with seven pages, backed by a Django REST API, a custom React CMS at `/admin/`, and SQLite.

```
TAVQEN-WEBSITE/
├── backend/     Django 6 + DRF API, CMS permissions, SQLite, management commands
├── website/     React 19 + TypeScript + Vite: public site, 3D scenes, admin CMS, tests
├── deploy/      Nginx, Gunicorn, systemd units, backup / restore / deploy scripts
└── *.md         Documentation (this file, architecture, database, API, deployment…)
```

| Document | Contents |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design, frontend & backend structure, 3D system |
| [DATABASE.md](DATABASE.md) | SQLite configuration, models, migrations, backups, PostgreSQL path |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | Endpoints, auth, errors, OpenAPI |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Ubuntu + Nginx + Gunicorn production setup |
| [ENVIRONMENT.md](ENVIRONMENT.md) | Every environment variable |
| [TESTING.md](TESTING.md) | Backend, unit and end-to-end tests |
| [SECURITY.md](SECURITY.md) | Security model and checklist |
| [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md) | Status, verification results, open items |

## Requirements

- Python 3.12+ (developed on 3.14)
- Node.js 20+ (developed on 24)
- No database server — SQLite is built in.

## Local setup

```bash
# 1. Backend
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                 # optional for local development
python manage.py migrate             # creates backend/db.sqlite3
python manage.py seed_site           # pages, sections, navigation, services, FAQs (idempotent)
python manage.py create_admin --email you@example.com   # prompts for a password
python manage.py runserver 127.0.0.1:8000

# 2. Frontend (new terminal)
cd website
npm install
npm run dev                          # http://localhost:5173 (proxies /api and /media to :8000)
```

- Public site: http://localhost:5173
- CMS: http://localhost:5173/admin/
- API docs (Swagger): http://127.0.0.1:8000/api/docs/ · ReDoc: `/api/redoc/` · schema: `/api/schema/`
- Django's built-in admin (super admins only, fallback tool): http://127.0.0.1:8000/django-admin/

## Common commands

| Task | Command |
| --- | --- |
| Backend tests | `cd backend && python manage.py test apps` |
| Frontend unit tests | `cd website && npm test` |
| End-to-end tests | `cd website && npx playwright install chromium && npm run test:e2e` |
| Type-check | `cd website && npm run typecheck` |
| Production build | `cd website && npm run build` |
| Backup the database | `cd backend && python manage.py backup_db --dest ./backups` |
| Create another admin | `python manage.py create_admin --email x@y.com --role ADMIN` |

## Content

The site launches **visually complete but honest**: services (the eight disciplines Tavqen offers), page copy, FAQs about the inquiry process and navigation are seeded. Products, projects, case studies, team members and job openings start empty and show designed empty states. The four product candidates (Tavqen PDF, VPlayer, ImageTool, VPN) are seeded as **private drafts** with no invented features. Legal pages are seeded as drafts that must be written before publishing. Nothing fabricated — no clients, stats, testimonials, addresses or download counts.
