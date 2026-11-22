"""Consistent online backup of the SQLite database.

Uses SQLite's backup API (safe while the application is writing), verifies
the copy with ``PRAGMA integrity_check`` and prunes old backups.

    python manage.py backup_db --dest /var/backups/tavqen --keep 14
"""

from __future__ import annotations

import gzip
import shutil
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Create a verified, compressed SQLite backup."

    def add_arguments(self, parser):
        parser.add_argument("--dest", default=str(settings.BASE_DIR / "backups"))
        parser.add_argument("--keep", type=int, default=14, help="Number of backups to retain (0 = keep all).")
        parser.add_argument("--no-compress", action="store_true")

    def handle(self, *args, **opts):
        source = Path(settings.DATABASES["default"]["NAME"])
        if not source.exists():
            raise CommandError(f"Database not found: {source}")
        dest_dir = Path(opts["dest"])
        dest_dir.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        target = dest_dir / f"tavqen-{stamp}.sqlite3"

        src = sqlite3.connect(f"file:{source}?mode=ro", uri=True, timeout=30)
        dst = sqlite3.connect(target)
        try:
            with dst:
                src.backup(dst, pages=1024)
            result = dst.execute("PRAGMA integrity_check").fetchone()[0]
        finally:
            dst.close()
            src.close()
        if result != "ok":
            target.unlink(missing_ok=True)
            raise CommandError(f"Integrity check failed on backup: {result}")

        final = target
        if not opts["no_compress"]:
            final = target.with_suffix(".sqlite3.gz")
            with open(target, "rb") as fin, gzip.open(final, "wb", compresslevel=6) as fout:
                shutil.copyfileobj(fin, fout)
            target.unlink()
        try:
            final.chmod(0o600)
        except OSError:  # pragma: no cover - Windows
            pass

        if opts["keep"] > 0:
            backups = sorted(dest_dir.glob("tavqen-*.sqlite3*"), reverse=True)
            for old in backups[opts["keep"]:]:
                old.unlink()

        self.stdout.write(self.style.SUCCESS(f"Backup written: {final} ({final.stat().st_size} bytes)"))
