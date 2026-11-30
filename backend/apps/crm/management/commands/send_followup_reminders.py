"""Email reminders for follow-ups that are due (each one at most once).

Run every few minutes from a scheduler (see deploy/systemd/tavqen-crm.timer):

    python manage.py send_followup_reminders

Without SMTP (EMAIL_HOST unset) nothing is sent or marked; due follow-ups are
still shown on the CRM dashboard.
"""

from django.core.management.base import BaseCommand

from apps.crm.services import send_due_follow_up_reminders


class Command(BaseCommand):
    help = "Send one email reminder per due follow-up."

    def handle(self, *args, **opts):
        r = send_due_follow_up_reminders()
        if not r["email_enabled"]:
            self.stdout.write(f"{r['due']} follow-up(s) due. Email is not configured (EMAIL_HOST unset): no reminders sent.")
            return
        self.stdout.write(self.style.SUCCESS(f"{r['sent']} reminder(s) sent of {r['due']} due."))
        if r["skipped_no_recipient"]:
            self.stderr.write(f"{r['skipped_no_recipient']} skipped: no assignee and NOTIFY_EMAILS is empty.")
