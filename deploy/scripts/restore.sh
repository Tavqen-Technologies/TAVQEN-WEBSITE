#!/usr/bin/env bash
# Restore a database backup produced by backup.sh.
#   sudo -u tavqen deploy/scripts/restore.sh /srv/tavqen/backups/db/tavqen-YYYYmmddTHHMMSSZ.sqlite3.gz
# Stops the app, keeps a copy of the current DB, verifies integrity, restarts.
set -euo pipefail

BACKUP="${1:?Usage: restore.sh <backup .sqlite3 or .sqlite3.gz>}"
DB="${SQLITE_PATH:-/srv/tavqen/data/db.sqlite3}"
SERVICE="${SERVICE:-tavqen}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TMP="$(mktemp --suffix=.sqlite3)"

case "$BACKUP" in
  *.gz) gunzip -c "$BACKUP" > "$TMP" ;;
  *)    cp "$BACKUP" "$TMP" ;;
esac

RESULT="$(sqlite3 "$TMP" 'PRAGMA integrity_check;')"
if [ "$RESULT" != "ok" ]; then
  echo "Backup failed integrity check: $RESULT" >&2
  rm -f "$TMP"; exit 1
fi

echo "Stopping $SERVICE…"
sudo systemctl stop "$SERVICE"
if [ -f "$DB" ]; then
  cp "$DB" "$DB.pre-restore-$STAMP"
  rm -f "$DB-wal" "$DB-shm"
fi
install -m 640 "$TMP" "$DB"
rm -f "$TMP"
echo "Starting $SERVICE…"
sudo systemctl start "$SERVICE"
curl -fsS http://127.0.0.1:8000/api/v1/health/ && echo " — restore complete (previous DB kept at $DB.pre-restore-$STAMP)"
