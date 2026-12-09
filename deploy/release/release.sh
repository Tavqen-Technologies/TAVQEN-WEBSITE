#!/usr/bin/env bash
# Tavqen release-based deployment. Run on the server as the `tavqen` user:
#
#   tavqen-release prepare  <40-char commit sha>     build + verify a new release (production untouched)
#   tavqen-release activate <release-NNN> [--migrate] back up, (migrate), switch `current`, restart, verify
#   tavqen-release rollback [<release-NNN>]          switch `current` back (default: previous release)
#   tavqen-release list                              show releases, their commits and which is live
#
# Layout (BASE=/var/www/tavqen):
#   repo.git/                 bare mirror of GitHub, fetched with the read-only deploy key
#   releases/release-NNN/     one exported commit each, with its own venv, frontend build and static files
#   shared/.env               production configuration (mode 600), symlinked into every release
#   shared/data/              db.sqlite3 (+ -wal, -shm)
#   shared/media/ shared/private_media/ shared/logs/ shared/cache/ shared/backups/
#   current -> releases/release-NNN
#
# Safety rules built in:
#   * Only a full commit sha reachable from the approved branch (origin `production`) can be prepared.
#   * `prepare` never touches the live database, the live service or `current`: migrations and a smoke
#     test run against a throwaway COPY of the production database on 127.0.0.1:8001.
#   * `activate` refuses to run pending migrations unless --migrate is given, always takes a backup first,
#     asks for typed confirmation, and switches `current` back automatically if the health check fails.
#   * The previous release is never pruned.
set -euo pipefail
umask 027

BASE="${TAVQEN_BASE:-/var/www/tavqen}"
REPO="$BASE/repo.git"
RELEASES="$BASE/releases"
SHARED="$BASE/shared"
CURRENT="$BASE/current"
APPROVED_BRANCH="${TAVQEN_BRANCH:-production}"
SERVICE="${TAVQEN_SERVICE:-tavqen}"
KEEP_RELEASES="${TAVQEN_KEEP_RELEASES:-5}"
PYTHON="${TAVQEN_PYTHON:-python3}"
SMOKE_PORT="${TAVQEN_SMOKE_PORT:-8001}"
LIVE_URL="http://127.0.0.1:8000"

say()  { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

confirm() {  # confirm "<prompt>" "<word the operator must type>"
  local answer
  [ -t 0 ] || fail "Confirmation needs an interactive terminal (connect with: ssh -t ...)."
  read -r -p "$1 Type '$2' to continue: " answer
  [ "$answer" = "$2" ] || fail "Not confirmed; nothing changed."
}

env_value() {  # read one key from shared/.env without sourcing it (values may contain spaces/<>)
  grep -E "^$1=" "$SHARED/.env" | tail -n1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//; s/^["'\'']//; s/["'\'']$//; s/[[:space:]]+$//'
}

site_host() { env_value SITE_URL | sed -E 's#^https?://##; s#/.*$##'; }

http_check() {  # http_check <base-url> : health endpoint + home page + one API call
  local url="$1" host
  host="$(site_host)"
  curl -fsS --max-time 10 "$url/api/v1/health/" | grep -q '"database":"ok"' || return 1
  curl -fsS --max-time 15 -o /dev/null -H "Host: $host" -H "X-Forwarded-Proto: https" "$url/" || return 1
  curl -fsS --max-time 15 -o /dev/null -H "Host: $host" -H "X-Forwarded-Proto: https" "$url/api/v1/site-settings/" || return 1
}

wait_healthy() {  # wait_healthy <base-url> <tries>
  local i
  for ((i = 1; i <= $2; i++)); do
    http_check "$1" && return 0
    sleep 2
  done
  return 1
}

preflight() {
  [ "$(id -un)" = "tavqen" ] || fail "Run as the tavqen user: sudo -u tavqen -H tavqen-release ..."
  [ -d "$REPO" ] || fail "$REPO missing (see deploy/release/RUNBOOK.md, server setup)."
  [ -f "$SHARED/.env" ] || fail "$SHARED/.env missing."
  [ "$(stat -c %a "$SHARED/.env")" = "600" ] || fail "$SHARED/.env must be mode 600."
  # Static files and the frontend build live inside each release so rollback restores matching assets.
  for key in STATIC_ROOT FRONTEND_DIST; do
    grep -qE "^$key=" "$SHARED/.env" && fail "$key must NOT be set in shared/.env (it is per release)."
  done
  [ "$(env_value DJANGO_ENV)" = "production" ] || fail "shared/.env must set DJANGO_ENV=production."
}

release_sha() { cat "$RELEASES/$1/REVISION" 2>/dev/null || echo "?"; }
live_release() { [ -L "$CURRENT" ] && basename "$(readlink -f "$CURRENT")" || echo ""; }

switch_to() {  # atomic symlink swap
  ln -sfn "$RELEASES/$1" "$BASE/current.tmp"
  mv -Tf "$BASE/current.tmp" "$CURRENT"
}

restart_service() { sudo -n /usr/bin/systemctl restart "$SERVICE"; }

# ----------------------------------------------------------------------------------------------
cmd_prepare() {
  local sha="${1:-}"
  [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || fail "Give the exact approved commit as a full 40-character sha."
  preflight

  say "Fetching from GitHub (read-only deploy key)"
  git --git-dir="$REPO" fetch --prune --quiet origin
  git --git-dir="$REPO" cat-file -e "$sha^{commit}" 2>/dev/null || fail "Commit $sha not found on GitHub."
  git --git-dir="$REPO" merge-base --is-ancestor "$sha" "refs/heads/$APPROVED_BRANCH" \
    || fail "Commit $sha is not on the approved branch '$APPROVED_BRANCH'. Refusing."

  local last n name rel
  last="$(find "$RELEASES" -maxdepth 1 -name 'release-[0-9][0-9][0-9]' -printf '%f\n' 2>/dev/null | sort | tail -n1)"
  if [ -z "$last" ]; then n=1; else n=$(( 10#${last#release-} + 1 )); fi
  name="$(printf 'release-%03d' "$n")"
  rel="$RELEASES/$name"
  [ ! -e "$rel" ] || fail "$rel already exists."
  local tmp="$rel.partial"
  rm -rf "$tmp"
  trap 'rm -rf "$tmp"' ERR

  say "Exporting $sha into $name (no .git directory in the release)"
  mkdir -p "$tmp"
  git --git-dir="$REPO" archive --format=tar "$sha" | tar -x -C "$tmp"
  echo "$sha" > "$tmp/REVISION"
  # Defence in depth: refuse a commit that carries a database, backup, key or env file.
  if find "$tmp" \( -name '*.sqlite3*' -o -name 'db.sqlite3*' -o -name '*.pem' -o -name '.env' -o -path '*/private_media/*' \) | grep -q .; then
    find "$tmp" \( -name '*.sqlite3*' -o -name 'db.sqlite3*' -o -name '*.pem' -o -name '.env' -o -path '*/private_media/*' \) >&2
    fail "Commit contains database/backup/key/env files. Refusing to deploy it."
  fi
  ln -s "$SHARED/.env" "$tmp/backend/.env"

  say "Backend dependencies (isolated venv for this release)"
  "$PYTHON" -m venv "$tmp/backend/.venv"
  "$tmp/backend/.venv/bin/pip" install -q --upgrade pip
  "$tmp/backend/.venv/bin/pip" install -q -r "$tmp/backend/requirements.txt"

  say "Frontend build"
  (cd "$tmp/website" && npm ci --no-audit --no-fund --loglevel=error && npm run build >/dev/null)
  [ -f "$tmp/website/dist/index.html" ] || fail "Frontend build produced no dist/index.html."
  rm -rf "$tmp/website/node_modules"   # not needed at runtime; saves disk per release

  local py="$tmp/backend/.venv/bin/python" manage="$tmp/backend/manage.py"
  export STATIC_ROOT="$tmp/backend/staticfiles"

  say "Settings sanity (production mode, DEBUG off)"
  (cd "$tmp/backend" && "$py" -c '
import django, os
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()
from django.conf import settings as s
assert s.IS_PRODUCTION, "DJANGO_ENV is not production"
assert not s.DEBUG, "DEBUG is on"
assert s.SECRET_KEY and "insecure" not in s.SECRET_KEY, "weak SECRET_KEY"
print("ok: production, DEBUG off, hosts =", ",".join(s.ALLOWED_HOSTS))
')

  say "Static files"
  (cd "$tmp/backend" && "$py" "$manage" collectstatic --noinput -v 0)

  say "Django deployment checks"
  (cd "$tmp/backend" && "$py" "$manage" check --deploy --fail-level ERROR)
  (cd "$tmp/backend" && "$py" "$manage" makemigrations --check --dry-run >/dev/null) \
    || fail "Models and migrations are out of sync in this commit."

  say "Pre-migration check against the LIVE database (read only: --plan)"
  if [ ! -f "$(env_value SQLITE_PATH)" ]; then
    # First deployment: do not let Django create an empty live database file during a dry run.
    echo "No live database yet at $(env_value SQLITE_PATH): initial setup (all migrations)." | tee "$tmp/PENDING_MIGRATIONS.txt"
    echo "yes" > "$tmp/MIGRATIONS_REQUIRED"
  else
    (cd "$tmp/backend" && "$py" "$manage" migrate --plan) | tee "$tmp/PENDING_MIGRATIONS.txt"
  fi
  if [ -f "$tmp/MIGRATIONS_REQUIRED" ]; then
    :
  elif grep -q 'No planned migration operations' "$tmp/PENDING_MIGRATIONS.txt"; then
    echo "none" > "$tmp/MIGRATIONS_REQUIRED"
  else
    echo "yes" > "$tmp/MIGRATIONS_REQUIRED"
  fi

  say "Rehearsal on a COPY of the production database"
  local rehearsal; rehearsal="$(mktemp -d)"
  local live_db; live_db="$(env_value SQLITE_PATH)"
  if [ -f "$live_db" ]; then
    sqlite3 "$live_db" ".backup '$rehearsal/db.sqlite3'"   # consistent online copy
  fi
  (
    export SQLITE_PATH="$rehearsal/db.sqlite3" CACHE_DIR="$rehearsal/cache" LOG_TO_FILE=false \
           EMAIL_PROVIDER=none
    cd "$tmp/backend"
    "$py" "$manage" migrate --noinput -v 1
    "$tmp/backend/.venv/bin/gunicorn" config.wsgi:application --bind "127.0.0.1:$SMOKE_PORT" \
      --workers 1 --threads 2 --pid "$rehearsal/gunicorn.pid" --daemon \
      --error-logfile "$rehearsal/gunicorn.log"
    ok=0; wait_healthy "http://127.0.0.1:$SMOKE_PORT" 15 && ok=1
    kill "$(cat "$rehearsal/gunicorn.pid")" 2>/dev/null || true
    [ "$ok" = 1 ] || { tail -n 40 "$rehearsal/gunicorn.log" >&2; exit 1; }
  ) || { rm -rf "$rehearsal"; fail "Smoke test of the new release failed (production untouched)."; }
  rm -rf "$rehearsal"

  date -u +%FT%TZ > "$tmp/PREPARED"
  mv "$tmp" "$rel"
  trap - ERR

  say "Prepared $name from $sha"
  echo "Migrations required: $(cat "$rel/MIGRATIONS_REQUIRED") (see $rel/PENDING_MIGRATIONS.txt)"
  echo "Production is unchanged. To go live (after approval):"
  if [ "$(cat "$rel/MIGRATIONS_REQUIRED")" = "yes" ]; then
    echo "  tavqen-release activate $name --migrate"
  else
    echo "  tavqen-release activate $name"
  fi
}

# ----------------------------------------------------------------------------------------------
cmd_activate() {
  local name="${1:-}" migrate=0
  [ "${2:-}" = "--migrate" ] && migrate=1
  [[ "$name" =~ ^release-[0-9]{3}$ ]] || fail "Usage: activate release-NNN [--migrate]"
  preflight
  local rel="$RELEASES/$name"
  [ -f "$rel/PREPARED" ] || fail "$name was not prepared successfully."
  local prev; prev="$(live_release)"
  [ "$prev" != "$name" ] || fail "$name is already live."

  # Re-check pending migrations now: the live DB may have moved since prepare.
  local py="$rel/backend/.venv/bin/python"
  local plan; plan="$(cd "$rel/backend" && "$py" manage.py migrate --plan)"
  local needs=1; grep -q 'No planned migration operations' <<<"$plan" && needs=0
  if [ "$needs" = 1 ] && [ "$migrate" = 0 ]; then
    echo "$plan"
    fail "This release needs production migrations. Re-run with --migrate once they are approved."
  fi

  echo "Live:     ${prev:-<none>} ($( [ -n "$prev" ] && release_sha "$prev"))"
  echo "Activate: $name ($(release_sha "$name"))"
  [ "$needs" = 1 ] && { echo "Migrations to apply:"; echo "$plan"; }
  confirm "This changes PRODUCTION." "$name"

  if [ -s "$(env_value SQLITE_PATH)" ]; then
    say "Backup (database + uploads) before any change"
    sudo -n /usr/bin/systemctl start tavqen-backup.service
    ls -1t "$SHARED/backups/db" | head -n1 | sed 's/^/latest backup: /'
  else
    say "No live database yet (first deployment): nothing to back up"
  fi

  if [ "$needs" = 1 ]; then
    say "Applying production migrations"
    (cd "$rel/backend" && "$py" manage.py migrate --noinput)
  fi

  say "Switching current -> $name and restarting $SERVICE"
  [ -n "$prev" ] && echo "$prev" > "$BASE/.previous_release"
  switch_to "$name"
  restart_service

  if wait_healthy "$LIVE_URL" 20; then
    say "$name is live ($(release_sha "$name"))"
    prune
  else
    echo "Health check FAILED after activating $name." >&2
    if [ -n "$prev" ]; then
      echo "Switching back to $prev." >&2
      switch_to "$prev"; restart_service
      wait_healthy "$LIVE_URL" 20 && echo "$prev is serving again." >&2
    fi
    [ "$needs" = 1 ] && echo "Migrations were applied and are kept (they only add tables/columns). The pre-deploy backup is in $SHARED/backups/db." >&2
    exit 1
  fi
}

cmd_rollback() {
  preflight
  local target="${1:-}"
  [ -n "$target" ] || target="$(cat "$BASE/.previous_release" 2>/dev/null || true)"
  [ -n "$target" ] && [ -f "$RELEASES/$target/PREPARED" ] || fail "No valid release to roll back to."
  local live; live="$(live_release)"
  echo "Live: $live ($(release_sha "$live"))  ->  roll back to: $target ($(release_sha "$target"))"
  echo "The database is NOT rolled back (see RUNBOOK: restore)."
  confirm "This changes PRODUCTION." "$target"
  echo "$live" > "$BASE/.previous_release"
  switch_to "$target"
  restart_service
  wait_healthy "$LIVE_URL" 20 && say "Rolled back to $target" || fail "Health check failed after rollback; investigate (journalctl -u $SERVICE)."
}

prune() {  # keep the newest $KEEP_RELEASES plus current and previous
  local live prev; live="$(live_release)"; prev="$(cat "$BASE/.previous_release" 2>/dev/null || true)"
  find "$RELEASES" -maxdepth 1 -name 'release-[0-9][0-9][0-9]' -printf '%f\n' | sort -r | tail -n +"$((KEEP_RELEASES + 1))" |
    while read -r old; do
      [ "$old" = "$live" ] || [ "$old" = "$prev" ] && continue
      echo "pruning $old"; rm -rf "${RELEASES:?}/$old"
    done
  find "$RELEASES" -maxdepth 1 -name '*.partial' -mmin +120 -exec rm -rf {} + 2>/dev/null || true
}

cmd_list() {
  local live; live="$(live_release)"
  for d in $(find "$RELEASES" -maxdepth 1 -name 'release-[0-9][0-9][0-9]' -printf '%f\n' | sort); do
    printf '%s %s  %s  prepared %s%s\n' "$([ "$d" = "$live" ] && echo '*' || echo ' ')" "$d" \
      "$(release_sha "$d" | cut -c1-12)" "$(cat "$RELEASES/$d/PREPARED" 2>/dev/null || echo 'INCOMPLETE')" \
      "$([ "$(cat "$RELEASES/$d/MIGRATIONS_REQUIRED" 2>/dev/null)" = yes ] && echo '  [had migrations]')"
  done
}

case "${1:-}" in
  prepare)  shift; cmd_prepare "$@" ;;
  activate) shift; cmd_activate "$@" ;;
  rollback) shift; cmd_rollback "$@" ;;
  list)     cmd_list ;;
  *) sed -n '2,8p' "$0"; exit 2 ;;
esac
