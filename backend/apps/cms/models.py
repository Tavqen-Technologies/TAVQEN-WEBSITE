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
    # Public-site contact channels and status line (redesign). Leave blank to hide.
    whatsapp_number = models.CharField(
        max_length=40, blank=True, help_text="International format, e.g. +91 98765 43210. Used for the WhatsApp button."
    )
    office_hours = models.CharField(max_length=160, blank=True, help_text="e.g. Mon - Fri, 9:30 AM - 7:00 PM IST")
    availability_text = models.CharField(
        max_length=120, blank=True, help_text="Footer status line shown while accepting projects, e.g. Accepting new projects"
    )
    # Replaceable brand imagery. Empty = the built-in brand files shipped with the site.
    header_logo = models.ForeignKey(
        MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        help_text="Logo in the site header (wide wordmark).",
    )
    footer_logo = models.ForeignKey(
        MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        help_text="Logo in the footer. Falls back to the header logo.",
    )
    brand_mark = models.ForeignKey(
        MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        help_text="Square brand mark (e.g. the About page logo card).",
    )
    fallback_image = models.ForeignKey(
        MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        help_text="Shown when a product, project or service has no image of its own.",
    )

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
    badge = models.CharField(max_length=20, blank=True, help_text="Optional short tag shown next to a footer link, e.g. New")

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
    NOT_FOUND = "not-found", "Page not found (404)"


class PageContent(PublishableModel, SeoFieldsMixin):
    """Editable hero and SEO content for each public page."""

    key = models.CharField(max_length=40, unique=True, choices=PageKey.choices)
    title = models.CharField(max_length=120)
    hero_eyebrow = models.CharField(max_length=80, blank=True)
    hero_title = models.CharField(max_length=200, blank=True)
    hero_highlight = models.CharField(
        max_length=120, blank=True, help_text="Optional words shown after the headline in the brand gradient."
    )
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

    class Layout(models.TextChoices):
        # Built-in: the page's own design places and styles this section by its key.
        BUILT_IN = "", "Built into the page design"
        # Approved reusable layouts for sections added in the CMS (shown after the page's own sections).
        TEXT = "text", "Text"
        IMAGE_TEXT = "image_text", "Image and text"
        TEXT_IMAGE = "text_image", "Text and image"
        CARDS = "cards", "Card grid"
        STATS = "stats", "Statistics"
        STEPS = "steps", "Process steps / timeline"
        GALLERY = "gallery", "Image gallery"
        LOGOS = "logos", "Logo collection"
        FAQ = "faq", "Questions and answers"
        CTA = "cta", "Call to action"

    page = models.ForeignKey(PageContent, on_delete=models.CASCADE, related_name="sections")
    key = models.SlugField(max_length=60)
    layout = models.CharField(max_length=20, choices=Layout.choices, default=Layout.BUILT_IN, blank=True)
    eyebrow = models.CharField(max_length=80, blank=True)
    title = models.CharField(max_length=200, blank=True)
    body = models.TextField(blank=True)
    items = models.JSONField(
        default=list, blank=True, help_text='List of {"title": "", "description": ""} entries.'
    )
    cta_label = models.CharField(max_length=60, blank=True)
    cta_url = models.CharField(max_length=300, blank=True)
    # Redesign additions: gradient phrase after the title, a second button and a small note.
    highlight = models.CharField(max_length=120, blank=True, help_text="Optional words shown after the title in the brand gradient.")
    secondary_label = models.CharField(max_length=60, blank=True)
    secondary_url = models.CharField(max_length=300, blank=True)
    note = models.CharField(max_length=240, blank=True)
    image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    mobile_image = models.ForeignKey(
        MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        help_text="Optional image for small screens. Falls back to the main image.",
    )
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


class SectionMedia(models.Model):
    """Ordered images shown by a section (e.g. the home hero showcase strip)."""

    section = models.ForeignKey(PageSection, on_delete=models.CASCADE, related_name="media_items")
    media = models.ForeignKey(MediaAsset, on_delete=models.CASCADE, related_name="+")
    caption = models.CharField(max_length=240, blank=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]
        constraints = [models.UniqueConstraint(fields=["section", "media"], name="unique_media_per_section")]

    def __str__(self) -> str:
        return f"{self.section} image #{self.display_order}"


class InterfaceText(TimeStampedModel):
    """
    An administrator's wording for one piece of interface text (button labels,
    empty states, form labels, confirmation messages...).

    The catalogue of keys and their default wording lives with the public site
    (website/src/lib/uiText.ts); only edited wording is stored here, so a blank
    or deleted row simply restores the default.
    """

    key = models.CharField(max_length=120, unique=True)
    value = models.TextField(max_length=2000)

    class Meta:
        ordering = ["key"]
        verbose_name = "interface text"
        verbose_name_plural = "interface text"

    def __str__(self) -> str:
        return self.key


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
    """
    Page-level SEO for one public path (e.g. /products/tavqen-pdf).

    The editable fields are the *working copy*. What the public site uses is
    ``live`` - a snapshot taken when an administrator publishes the SEO
    change - so drafts and changes awaiting review never reach crawlers.
    """

    class Workflow(models.TextChoices):
        DRAFT = "draft", "Draft"
        NEEDS_REVIEW = "needs_review", "Needs review"
        APPROVED = "approved", "Approved"
        PUBLISHED = "published", "Published"

    class ImagePreview(models.TextChoices):
        DEFAULT = "", "Default"
        NONE = "none", "None"
        STANDARD = "standard", "Standard"
        LARGE = "large", "Large"

    class OgType(models.TextChoices):
        DEFAULT = "", "Default"
        WEBSITE = "website", "website"
        ARTICLE = "article", "article"

    class TwitterCard(models.TextChoices):
        DEFAULT = "", "Default"
        SUMMARY = "summary", "Summary"
        LARGE = "summary_large_image", "Summary with large image"

    path = models.CharField(max_length=300, unique=True, help_text="Path beginning with /")
    # Search appearance (no hard display limits: guidance is shown in the editor).
    title = models.CharField(max_length=200, blank=True)
    description = models.CharField(max_length=400, blank=True)
    canonical_url = models.URLField(blank=True)
    og_image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Editorial planning only - never rendered as a meta keywords tag.
    focus_keyword = models.CharField(max_length=120, blank=True)
    secondary_keywords = models.JSONField(default=list, blank=True)
    notes = models.TextField(blank=True)
    # Indexing directives.
    noindex = models.BooleanField(default=False)
    nofollow = models.BooleanField(default=False)
    max_snippet = models.IntegerField(null=True, blank=True, help_text="-1 = no limit, 0 = no snippet")
    max_image_preview = models.CharField(max_length=10, choices=ImagePreview.choices, default="", blank=True)
    max_video_preview = models.IntegerField(null=True, blank=True, help_text="Seconds; -1 = no limit")
    # Social sharing.
    og_title = models.CharField(max_length=200, blank=True)
    og_description = models.CharField(max_length=400, blank=True)
    og_type = models.CharField(max_length=10, choices=OgType.choices, default="", blank=True)
    twitter_card = models.CharField(max_length=20, choices=TwitterCard.choices, default="", blank=True)
    twitter_title = models.CharField(max_length=200, blank=True)
    twitter_description = models.CharField(max_length=400, blank=True)
    twitter_image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Validated JSON-LD added to (or replacing same-type) generated schema.
    custom_json_ld = models.JSONField(null=True, blank=True)
    # Workflow.
    workflow_status = models.CharField(max_length=14, choices=Workflow.choices, default=Workflow.DRAFT, db_index=True)
    live = models.JSONField(default=dict, blank=True)
    assigned_to = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="seo_assignments"
    )
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    approved_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    published_at = models.DateTimeField(null=True, blank=True)

    # Fields copied into ``live`` on publish.
    SNAPSHOT_FIELDS = (
        "title", "description", "canonical_url", "og_image_id", "noindex", "nofollow", "max_snippet",
        "max_image_preview", "max_video_preview", "og_title", "og_description", "og_type", "twitter_card",
        "twitter_title", "twitter_description", "twitter_image_id", "custom_json_ld",
    )

    class Meta:
        ordering = ["path"]
        verbose_name = "Page SEO"
        verbose_name_plural = "Page SEO"

    def __str__(self) -> str:
        return self.path

    @staticmethod
    def normalize_path(value: str) -> str:
        p = "/" + (value or "").strip().split("?")[0].split("#")[0].lstrip("/")
        return p.rstrip("/") or "/"

    def save(self, *args, **kwargs):
        self.path = self.normalize_path(self.path)
        super().save(*args, **kwargs)

    def snapshot(self) -> dict:
        return {f: getattr(self, f) for f in self.SNAPSHOT_FIELDS}

    def working_differs_from_live(self) -> bool:
        if not self.live:
            return True
        return any(self.live.get(f) != getattr(self, f) for f in self.SNAPSHOT_FIELDS)


class ImageSlot(TimeStampedModel):
    """
    The image an administrator chose for one fixed visual location of the site
    (a page hero illustration, a default card cover, a hero background...).

    The catalogue of slots, their names and their built-in defaults lives with the
    public site (website/src/lib/imageSlots.ts). Only a chosen replacement is stored
    here: deleting the row restores the built-in default.
    """

    key = models.CharField(max_length=80, unique=True)
    image = models.ForeignKey("media_library.MediaAsset", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    mobile_image = models.ForeignKey(
        "media_library.MediaAsset", null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        help_text="Optional version for small screens.",
    )

    class Fit(models.TextChoices):
        DEFAULT = "", "Design default"
        COVER = "cover", "Fill the frame (may crop)"
        CONTAIN = "contain", "Show the whole image"
        NATURAL = "natural", "Natural size (never enlarged)"

    fit = models.CharField(max_length=10, choices=Fit.choices, blank=True, default="")
    # "center", "top", "bottom", "left", "right" or a focal point such as "30% 70%"; blank = design default.
    position = models.CharField(max_length=12, blank=True, default="")

    class Meta:
        ordering = ["key"]

    def __str__(self) -> str:
        return self.key
