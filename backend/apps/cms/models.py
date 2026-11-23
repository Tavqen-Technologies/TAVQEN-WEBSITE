from __future__ import annotations

from django.db import models

from apps.core.models import PublishableModel, SeoFieldsMixin, SluggedMixin, TimeStampedModel
from apps.core.validators import validate_link_list
from apps.media_library.models import MediaAsset


class SiteSettings(TimeStampedModel):
    """Singleton holding global brand, contact and default SEO settings."""

    site_name = models.CharField(max_length=120, default="Tavqen Technology")
    tagline = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    contact_email = models.EmailField(blank=True)
    careers_email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    address = models.TextField(blank=True, help_text="Only publish a verified business address.")
    social_links = models.JSONField(default=list, blank=True, validators=[validate_link_list])
    footer_text = models.TextField(blank=True)
    footer_note = models.CharField(max_length=240, blank=True)
    default_seo_title = models.CharField(max_length=70, blank=True)
    default_seo_description = models.CharField(max_length=180, blank=True)
    default_og_image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    google_site_verification = models.CharField(max_length=120, blank=True)
    accepting_projects = models.BooleanField(default=True)

    class Meta:
        verbose_name = "site settings"
        verbose_name_plural = "site settings"

    def __str__(self) -> str:
        return "Site settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        if self.created_at is None:
            existing = type(self).objects.filter(pk=1).values_list("created_at", flat=True).first()
            if existing:
                self.created_at = existing
                self._state.adding = False
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):  # singleton cannot be deleted
        return (0, {})

    @classmethod
    def load(cls) -> "SiteSettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class NavigationItem(TimeStampedModel):
    class Location(models.TextChoices):
        HEADER = "header", "Header"
        FOOTER = "footer", "Footer"
        LEGAL = "legal", "Footer legal row"

    label = models.CharField(max_length=80)
    url = models.CharField(max_length=300, help_text="Internal path (/about) or full URL.")
    location = models.CharField(max_length=10, choices=Location.choices, default=Location.HEADER, db_index=True)
    group = models.CharField(max_length=60, blank=True, help_text="Footer column heading.")
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    open_in_new_tab = models.BooleanField(default=False)

    class Meta:
        ordering = ["location", "group", "display_order", "id"]
        indexes = [models.Index(fields=["location", "is_active", "display_order"])]

    def __str__(self) -> str:
        return f"{self.get_location_display()}: {self.label}"


class PageKey(models.TextChoices):
    HOME = "home", "Home"
    WHAT_WE_BUILD = "what-we-build", "What We Build"
    PRODUCTS = "products", "Products"
    PROJECTS = "projects", "Projects"
    ABOUT = "about", "About"
    CAREERS = "careers", "Careers"
    CONTACT = "contact", "Contact"


class PageContent(PublishableModel, SeoFieldsMixin):
    """Editable hero and SEO content for each public page."""

    key = models.CharField(max_length=40, unique=True, choices=PageKey.choices)
    title = models.CharField(max_length=120)
    hero_eyebrow = models.CharField(max_length=80, blank=True)
    hero_title = models.CharField(max_length=200, blank=True)
    hero_subtitle = models.TextField(blank=True)
    hero_cta_label = models.CharField(max_length=60, blank=True)
    hero_cta_url = models.CharField(max_length=300, blank=True)
    hero_secondary_label = models.CharField(max_length=60, blank=True)
    hero_secondary_url = models.CharField(max_length=300, blank=True)
    og_image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta(PublishableModel.Meta):
        ordering = ["display_order", "key"]

    def __str__(self) -> str:
        return self.title


class PageSection(TimeStampedModel):
    """A named content block within a page (e.g. home 'philosophy')."""

    page = models.ForeignKey(PageContent, on_delete=models.CASCADE, related_name="sections")
    key = models.SlugField(max_length=60)
    eyebrow = models.CharField(max_length=80, blank=True)
    title = models.CharField(max_length=200, blank=True)
    body = models.TextField(blank=True)
    items = models.JSONField(
        default=list, blank=True, help_text='List of {"title": "", "description": ""} entries.'
    )
    cta_label = models.CharField(max_length=60, blank=True)
    cta_url = models.CharField(max_length=300, blank=True)
    image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    display_order = models.PositiveIntegerField(default=0)
    is_visible = models.BooleanField(default=True)
    # Real product records shown by a section (used by home/featured_products),
    # in the order chosen in the CMS. Products still appear publicly only while
    # they are published: selecting a product features it, it does not publish it.
    products = models.ManyToManyField(
        "products.Product", through="SectionProduct", blank=True, related_name="featured_in_sections"
    )

    class Meta:
        ordering = ["page", "display_order", "id"]
        constraints = [models.UniqueConstraint(fields=["page", "key"], name="unique_section_key_per_page")]

    def __str__(self) -> str:
        return f"{self.page.key}/{self.key}"

    def ordered_product_ids(self) -> list[int]:
        return [link.product_id for link in self.product_links.all()]


class SectionProduct(models.Model):
    """Ordered link between a page section and a product record."""

    section = models.ForeignKey(PageSection, on_delete=models.CASCADE, related_name="product_links")
    product = models.ForeignKey("products.Product", on_delete=models.CASCADE, related_name="section_links")
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [models.UniqueConstraint(fields=["section", "product"], name="unique_product_per_section")]

    def __str__(self) -> str:
        return f"{self.section} → {self.product_id} (#{self.position})"


class FAQ(PublishableModel):
    question = models.CharField(max_length=240)
    answer = models.TextField()
    category = models.CharField(max_length=60, blank=True, db_index=True)

    class Meta(PublishableModel.Meta):
        verbose_name = "FAQ"
        verbose_name_plural = "FAQs"

    def __str__(self) -> str:
        return self.question


class LegalPage(SluggedMixin, PublishableModel, SeoFieldsMixin):
    title = models.CharField(max_length=160)
    body = models.TextField(help_text="Markdown-style plain text. Blank lines separate paragraphs; lines starting with # are headings.")
    effective_date = models.DateField(null=True, blank=True)

    class Meta(PublishableModel.Meta):
        pass

    def __str__(self) -> str:
        return self.title


class SEOSettings(TimeStampedModel):
    """Per-route SEO overrides (e.g. /products/tavqen-pdf)."""

    path = models.CharField(max_length=300, unique=True, help_text="Path beginning with /")
    title = models.CharField(max_length=70, blank=True)
    description = models.CharField(max_length=180, blank=True)
    canonical_url = models.URLField(blank=True)
    og_image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    noindex = models.BooleanField(default=False)

    class Meta:
        ordering = ["path"]
        verbose_name = "SEO override"
        verbose_name_plural = "SEO overrides"

    def __str__(self) -> str:
        return self.path

    def save(self, *args, **kwargs):
        p = "/" + (self.path or "").strip().lstrip("/")
        self.path = p.rstrip("/") or "/"
        super().save(*args, **kwargs)
