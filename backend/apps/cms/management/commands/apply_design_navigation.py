"""Rename header navigation to the redesign's labels and order (URLs unchanged).

Only items that still carry their original seed label are touched, so anything an
editor has already renamed in the CMS is left alone. Safe to run more than once.

    python manage.py apply_design_navigation --dry-run
    python manage.py apply_design_navigation
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.cms.models import NavigationItem

# url -> (original seed label, design label, design order)
DESIGN_HEADER = {
    "/": ("Home", "Home", 0),
    "/about": ("About", "Company", 1),
    "/what-we-build": ("What We Build", "Services", 2),
    "/products": ("Products", "Products", 3),
    "/projects": ("Projects", "Our Work", 4),
    "/careers": ("Careers", "Careers", 5),
    "/contact": ("Contact", "Start a Project", 6),
}


class Command(BaseCommand):
    help = "Apply the redesign's header navigation labels/order to untouched seed items."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Show the changes without saving.")

    @transaction.atomic
    def handle(self, *args, dry_run=False, **opts):
        changed = 0
        for item in NavigationItem.objects.filter(location="header", url__in=DESIGN_HEADER.keys()):
            seed_label, label, order = DESIGN_HEADER[item.url]
            if item.label not in (seed_label, label):
                self.stdout.write(f"skip  {item.url}: label edited in CMS ({item.label!r})")
                continue
            if item.label == label and item.display_order == order:
                continue
            self.stdout.write(f"{'would set' if dry_run else 'set'}  {item.url}: {item.label!r} #{item.display_order} -> {label!r} #{order}")
            item.label, item.display_order = label, order
            if not dry_run:
                item.save(update_fields=["label", "display_order", "updated_at"])
            changed += 1
        if dry_run:
            transaction.set_rollback(True)
        self.stdout.write(self.style.SUCCESS(f"{changed} item(s) {'would change' if dry_run else 'updated'}."))
