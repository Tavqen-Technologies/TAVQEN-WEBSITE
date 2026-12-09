#!/usr/bin/env bash
# Update an existing installation in place (run as the tavqen user on the server).
# Takes a backup first, then builds, migrates and reloads. Non-destructive.
set -euo pipefail

APP_DIR="${APP_DIR:-/srv/tavqen/app}"
cd "$APP_DIR"

echo "1/6 Backup"
deploy/scripts/backup.sh

echo "2/6 Pull code"
git pull --ff-only

echo "3/6 Backend dependencies"
cd backend
.venv/bin/pip install -q -r requirements.txt

echo "4/6 Migrate + static + seed (seed never overwrites content)"
.venv/bin/python manage.py migrate --noinput
.venv/bin/python manage.py collectstatic --noinput -v 0
.venv/bin/python manage.py seed_site
.venv/bin/python manage.py check --deploy

echo "5/6 Frontend build"
cd ../website
npm ci --no-audit --no-fund
npm run build

echo "6/6 Reload"
sudo systemctl reload tavqen
curl -fsS http://127.0.0.1:8000/api/v1/health/ && echo " — deployed"
