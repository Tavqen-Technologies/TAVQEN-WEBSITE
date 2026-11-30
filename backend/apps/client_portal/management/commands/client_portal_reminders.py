"""Client Portal reminders. Safe to run as often as you like (e.g. hourly or daily):
each reminder is sent at most once per person per event (notification dedupe keys).

    python manage.py client_portal_reminders [--dry-run]

* Invoices with a balance that are due within CLIENT_INVOICE_REMINDER_DAYS days, or overdue,
  notify members who may see invoices. Invoice statuses are NOT changed automatically;
  staff still mark invoices overdue themselves.
* Pending approvals due within 2 days notify members who may respond to them.
"""

from __future__ import annotations

from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.client_portal import services
from apps.client_portal.models import ClientApproval, ClientInvoice, ClientOrganization, ClientProject


class Command(BaseCommand):
    help = "Send Client Portal reminders for invoices and approvals that are due soon or overdue."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Only list what would be sent.")

    def handle(self, *args, dry_run=False, **options):
        today = timezone.localdate()
        soon = today + timedelta(days=settings.CLIENT_INVOICE_REMINDER_DAYS)
        sent = 0
        invoices = ClientInvoice.objects.filter(
            status__in=["ISSUED", "PARTIALLY_PAID", "OVERDUE"], due_date__isnull=False, due_date__lte=soon,
            organization__organization_status=ClientOrganization.Status.ACTIVE,
        ).select_related("organization").prefetch_related("payments")
        for inv in invoices:
            if inv.balance_due <= 0:
                continue
            overdue = inv.due_date < today
            title = f"Invoice {inv.invoice_number} is overdue" if overdue else f"Invoice {inv.invoice_number} is due {inv.due_date:%d %b %Y}"
            key = f"invoice_{'overdue' if overdue else 'due'}:{inv.pk}:{inv.due_date:%Y%m%d}"
            if dry_run:
                self.stdout.write(f"[dry-run] {inv.organization.organization_name}: {title}")
                continue
            sent += services.notify_members(
                inv.organization, services.audience(inv.organization, capability="view_invoices"),
                kind="invoice_overdue" if overdue else "invoice_due", title=title, link=f"/client/invoices/{inv.pk}", dedupe=key,
            )

        approvals = ClientApproval.objects.filter(
            status=ClientApproval.Status.PENDING, due_date__isnull=False, due_date__lte=today + timedelta(days=2),
            due_date__gte=today, project__visibility=ClientProject.Visibility.CLIENT,
            organization__organization_status=ClientOrganization.Status.ACTIVE,
        ).select_related("organization", "project")
        for a in approvals:
            title = f"Approval due {a.due_date:%d %b %Y}: {a.title}"
            if dry_run:
                self.stdout.write(f"[dry-run] {a.organization.organization_name}: {title}")
                continue
            sent += services.notify_members(
                a.organization, services.audience(a.organization, project=a.project, capability="respond_approvals"),
                kind="approval_due", title=title, link=f"/client/approvals?focus={a.pk}", dedupe=f"approval_due:{a.pk}:{a.round}",
            )
        self.stdout.write(self.style.SUCCESS(f"Client Portal reminders sent: {sent}"))
