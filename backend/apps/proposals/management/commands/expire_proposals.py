"""Mark sent proposals whose valid-until date has passed as Expired.

Expiry is also applied whenever a proposal is opened (staff list or client
link); this command keeps statuses accurate in between. Safe to run any time.

    python manage.py expire_proposals
"""

from django.core.management.base import BaseCommand

from apps.proposals.services import expire_due


class Command(BaseCommand):
    help = "Expire sent/viewed proposals past their valid-until date."

    def handle(self, *args, **opts):
        self.stdout.write(f"{expire_due()} proposal(s) expired.")
