"""Create missing CRM leads for website inquiries.

Safe to run any time: inquiries that already have a lead and spam inquiries
are skipped. Use it after a logged "could not create a lead" error, or after
importing inquiries by other means.

    python manage.py sync_inquiry_leads --dry-run
    python manage.py sync_inquiry_leads
"""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.crm.services import inquiries_missing_leads, lead_from_inquiry


class Command(BaseCommand):
    help = "Create CRM leads for non-spam inquiries that do not have one yet (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="List what would be created without writing.")

    def handle(self, *args, **opts):
        pending = list(inquiries_missing_leads())
        if not pending:
            self.stdout.write("All non-spam inquiries already have a lead.")
            return
        if opts["dry_run"]:
            for inq in pending:
                self.stdout.write(f"Would create a lead for INQ-{inq.pk:05d} ({inq.get_status_display()})")
            self.stdout.write(f"{len(pending)} lead(s) would be created.")
            return
        created, failed = 0, 0
        for inq in pending:
            try:
                with transaction.atomic():
                    lead = lead_from_inquiry(inq, event="synced_from_inquiry")
            except Exception as exc:  # keep going; report at the end
                failed += 1
                self.stderr.write(f"INQ-{inq.pk:05d}: {exc}")
                continue
            if lead is not None:
                created += 1
                self.stdout.write(f"INQ-{inq.pk:05d} -> {lead.lead_number}")
        self.stdout.write(self.style.SUCCESS(f"Created {created} lead(s)."))
        if failed:
            self.stderr.write(self.style.ERROR(f"{failed} inquiry(ies) failed; see messages above."))
