#!/usr/bin/env bash
# Consistent backup of the live SQLite database (SQLite online backup API via
# `manage.py backup_db`, with integrity check) plus media and private uploads.
# Safe to run while the site is serving traffic.
set -euo pipefail

APP_DIR="${APP_DIR:-/srv/tavqen/app}"
BACKUP_DIR="${BACKUP_DIR:-/srv/tavqen/backups}"
KEEP="${BACKUP_KEEP:-14}"
MEDIA_ROOT="${MEDIA_ROOT:-/srv/tavqen/media}"
PRIVATE_MEDIA_ROOT="${PRIVATE_MEDIA_ROOT:-/srv/tavqen/private_media}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

umask 077
mkdir -p "$BACKUP_DIR/db" "$BACKUP_DIR/files"

cd "$APP_DIR/backend"
.venv/bin/python manage.py backup_db --dest "$BACKUP_DIR/db" --keep "$KEEP"

tar -czf "$BACKUP_DIR/files/uploads-$STAMP.tar.gz" \
  -C "$(dirname "$MEDIA_ROOT")" "$(basename "$MEDIA_ROOT")" \
  -C "$(dirname "$PRIVATE_MEDIA_ROOT")" "$(basename "$PRIVATE_MEDIA_ROOT")"

# Retention for file archives
ls -1t "$BACKUP_DIR"/files/uploads-*.tar.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f

echo "Backup complete: $STAMP"
# Recommended: copy $BACKUP_DIR off-server (e.g. rclone/restic to object storage).
