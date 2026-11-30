from django.apps import AppConfig


class SeoConfig(AppConfig):
    name = "apps.seo"
    label = "seo"
    verbose_name = "SEO management"
    default_auto_field = "django.db.models.BigAutoField"

    def ready(self):
        from . import signals  # noqa: F401
