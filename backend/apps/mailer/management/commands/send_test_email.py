"""Send one test email through the configured provider and report the real outcome.

    python manage.py send_test_email you@yourdomain.com

Use only an address you own. While the SES account is in the sandbox, the
recipient must be a verified identity. To exercise bounce and complaint
handling without harming the sender reputation, use the SES mailbox simulator:
    bounce@simulator.amazonses.com   complaint@simulator.amazonses.com
    success@simulator.amazonses.com
"""

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.mailer import service as mailer


class Command(BaseCommand):
    help = "Send a test email and print what the provider answered."

    def add_arguments(self, parser):
        parser.add_argument("recipient")

    def handle(self, *args, recipient, **options):
        if not settings.EMAIL_ENABLED:
            raise CommandError("Email is not configured (EMAIL_PROVIDER=none). Nothing was sent.")
        self.stdout.write(f"Provider: {settings.EMAIL_PROVIDER}   From: {settings.DEFAULT_FROM_EMAIL}")
        result = mailer.send(kind="test", to=recipient, subject="Tavqen email delivery test", template="mailer/test",
                             context={"provider": settings.EMAIL_PROVIDER, "sent_at": timezone.now()})
        email = result.emails[0]
        self.stdout.write(f"Email log id: {email.pk}   Status: {email.get_status_display()}")
        if email.provider_message_id:
            self.stdout.write(f"Provider message id: {email.provider_message_id}")
        if email.error:
            self.stdout.write(self.style.ERROR(f"Error: {email.error}"))
        if result.accepted:
            self.stdout.write(self.style.SUCCESS(
                "Accepted by the provider. This is not proof of delivery: check the inbox, and the email log for a "
                "'Delivered' or 'Bounced' status once delivery events are connected."))
        else:
            raise CommandError("The message was not accepted.")
