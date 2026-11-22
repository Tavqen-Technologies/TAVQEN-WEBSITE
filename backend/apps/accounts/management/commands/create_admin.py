"""Create (or promote) a CMS administrator without hardcoded credentials.

    python manage.py create_admin --email you@example.com            # prompts for password
    DJANGO_ADMIN_PASSWORD=... python manage.py create_admin --email you@example.com --no-input
"""

from __future__ import annotations

import getpass
import os

from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import Role, User


class Command(BaseCommand):
    help = "Create a CMS user (default role SUPER_ADMIN)."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)
        parser.add_argument("--role", choices=[r.value for r in Role], default=Role.SUPER_ADMIN)
        parser.add_argument("--first-name", default="")
        parser.add_argument("--last-name", default="")
        parser.add_argument("--no-input", action="store_true", help="Read password from DJANGO_ADMIN_PASSWORD.")

    def handle(self, *args, **opts):
        email = opts["email"].strip().lower()
        if User.objects.filter(email=email).exists():
            raise CommandError(f"A user with email {email} already exists. Use the CMS to change roles.")
        if opts["no_input"]:
            password = os.environ.get("DJANGO_ADMIN_PASSWORD", "")
            if not password:
                raise CommandError("Set DJANGO_ADMIN_PASSWORD when using --no-input.")
        else:
            password = getpass.getpass("Password: ")
            if password != getpass.getpass("Password (again): "):
                raise CommandError("Passwords do not match.")
        candidate = User(email=email, first_name=opts["first_name"], last_name=opts["last_name"])
        try:
            password_validation.validate_password(password, candidate)
        except ValidationError as exc:
            raise CommandError(" ".join(exc.messages)) from exc
        role = opts["role"]
        if role == Role.SUPER_ADMIN:
            user = User.objects.create_superuser(email, password, first_name=opts["first_name"], last_name=opts["last_name"])
        else:
            user = User.objects.create_user(email, password, role=role, first_name=opts["first_name"], last_name=opts["last_name"])
        self.stdout.write(self.style.SUCCESS(f"Created {user.get_role_display()} {user.email}"))
