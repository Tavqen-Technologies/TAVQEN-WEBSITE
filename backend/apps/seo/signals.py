"""Keep page SEO attached to its content when a slug changes, and keep the
redirect cache fresh."""

from __future__ import annotations

from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver

from apps.careers.models import JobOpening
from apps.cms.models import LegalPage, SEOSettings
from apps.products.models import Product
from apps.projects.models import Project
from apps.services.models import Service

from .models import RedirectRule
from .redirects import invalidate_cache

PREFIXES = {Product: "/products/", Project: "/projects/", JobOpening: "/careers/", LegalPage: "/legal/", Service: "/what-we-build/"}


def _remember_slug(sender, instance, **kwargs):
    if instance.pk:
        instance._seo_old_slug = sender.objects.filter(pk=instance.pk).values_list("slug", flat=True).first()


def _move_seo_record(sender, instance, created, **kwargs):
    old = getattr(instance, "_seo_old_slug", None)
    if created or not old or old == instance.slug:
        return
    prefix = PREFIXES[sender]
    old_path, new_path = f"{prefix}{old}", f"{prefix}{instance.slug}"
    # Move the Page SEO record with the content (unless the new path already has one).
    if not SEOSettings.objects.filter(path=new_path).exists():
        SEOSettings.objects.filter(path=old_path).update(path=new_path)


for model in PREFIXES:
    pre_save.connect(_remember_slug, sender=model, dispatch_uid=f"seo-slug-pre-{model.__name__}")
    post_save.connect(_move_seo_record, sender=model, dispatch_uid=f"seo-slug-post-{model.__name__}")


@receiver(post_save, sender=RedirectRule, dispatch_uid="seo-redirect-cache-save")
@receiver(post_delete, sender=RedirectRule, dispatch_uid="seo-redirect-cache-delete")
def _redirects_changed(**kwargs):
    invalidate_cache()
