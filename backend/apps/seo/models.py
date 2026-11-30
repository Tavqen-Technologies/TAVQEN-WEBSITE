"""SEO management: global settings, redirects, robots.txt history, audit
issues and imported search-performance data.

Per-page SEO lives on ``apps.cms.models.SEOSettings`` (one record per public
path), which pre-dates this app and is extended rather than duplicated.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel
from apps.media_library.models import MediaAsset


class ImagePreview(models.TextChoices):
    DEFAULT = "", "Default"
    NONE = "none", "None"
    STANDARD = "standard", "Standard"
    LARGE = "large", "Large"


class SEOGlobalSettings(TimeStampedModel):
    """Singleton with site-wide SEO configuration.

    Site name, default title/description, default social image and the Google
    verification token already live on ``cms.SiteSettings`` and are reused.
    """

    canonical_domain = models.URLField(
        blank=True, help_text="e.g. https://tavqen.com - used for canonical URLs and the sitemap. Defaults to SITE_URL."
    )
    title_template = models.CharField(max_length=120, default="{title} | {site_name}")
    # Default robots directives applied to every indexable page.
    default_max_snippet = models.IntegerField(null=True, blank=True)
    default_max_image_preview = models.CharField(max_length=10, choices=ImagePreview.choices, default=ImagePreview.LARGE, blank=True)
    default_max_video_preview = models.IntegerField(null=True, blank=True)
    discourage_indexing = models.BooleanField(
        default=False, help_text="Adds noindex to every page (staging sites only). Never enable on production."
    )
    # Organization structured data (verified information only).
    organization_name = models.CharField(max_length=160, blank=True)
    organization_legal_name = models.CharField(max_length=200, blank=True)
    organization_description = models.TextField(blank=True)
    organization_logo = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    include_contact_point = models.BooleanField(default=False, help_text="Publish the site contact email as a ContactPoint.")
    twitter_site = models.CharField(max_length=40, blank=True, help_text="X/Twitter handle, e.g. @tavqen")
    bing_site_verification = models.CharField(max_length=120, blank=True)
    google_analytics_id = models.CharField(max_length=20, blank=True, help_text="GA4 measurement ID, e.g. G-XXXXXXX")
    # Sitemap content types.
    sitemap_include_products = models.BooleanField(default=True)
    sitemap_include_projects = models.BooleanField(default=True)
    sitemap_include_jobs = models.BooleanField(default=True)
    sitemap_include_legal = models.BooleanField(default=True)
    redirect_allowed_hosts = models.JSONField(
        default=list, blank=True, help_text="External hosts redirects may point to (https only)."
    )
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        verbose_name = "SEO settings"
        verbose_name_plural = "SEO settings"

    def __str__(self) -> str:
        return "SEO settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        return (0, {})

    @classmethod
    def load(cls) -> "SEOGlobalSettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    @property
    def base_url(self) -> str:
        return (self.canonical_domain or settings.SITE_URL).rstrip("/")


class RedirectRule(TimeStampedModel):
    class Type(models.IntegerChoices):
        PERMANENT = 301, "301 Permanent"
        TEMPORARY = 302, "302 Temporary"
        GONE = 410, "410 Gone"

    source_path = models.CharField(max_length=300, unique=True)
    destination = models.CharField(max_length=500, blank=True)
    redirect_type = models.PositiveSmallIntegerField(choices=Type.choices, default=Type.PERMANENT)
    is_active = models.BooleanField(default=True, db_index=True)
    note = models.CharField(max_length=240, blank=True)
    hit_count = models.PositiveIntegerField(default=0)
    last_hit_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["source_path"]

    def __str__(self) -> str:
        return f"{self.source_path} → {self.destination or self.redirect_type}"


class RobotsTxtVersion(models.Model):
    """Every saved robots.txt is kept; exactly one (or none = safe default) is active."""

    content = models.TextField(blank=True)
    note = models.CharField(max_length=240, blank=True)
    is_active = models.BooleanField(default=False, db_index=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"robots.txt #{self.pk}"


class SEOAuditRun(models.Model):
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    triggered_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    pages_scanned = models.PositiveIntegerField(default=0)
    counts = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-started_at"]


class Severity(models.TextChoices):
    CRITICAL = "critical", "Critical"
    WARNING = "warning", "Warning"
    IMPROVEMENT = "improvement", "Improvement"
    INFO = "info", "Informational"


class SEOIssue(TimeStampedModel):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        IN_PROGRESS = "in_progress", "In progress"
        RESOLVED = "resolved", "Resolved"
        IGNORED = "ignored", "Ignored"

    key = models.CharField(max_length=400, unique=True)
    code = models.CharField(max_length=60, db_index=True)
    severity = models.CharField(max_length=12, choices=Severity.choices, db_index=True)
    path = models.CharField(max_length=300, db_index=True)
    page_label = models.CharField(max_length=200, blank=True)
    page_kind = models.CharField(max_length=20, blank=True, db_index=True)
    page_status = models.CharField(max_length=12, blank=True)
    message = models.CharField(max_length=400)
    details = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.OPEN, db_index=True)
    ignore_reason = models.CharField(max_length=300, blank=True)
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="seo_issues")
    first_seen = models.DateTimeField(auto_now_add=True)
    last_seen = models.DateTimeField(null=True, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["status", "severity", "path"]

    def __str__(self) -> str:
        return f"{self.code} {self.path}"


class SearchPerformanceImport(models.Model):
    """A Search Console performance report imported by a team member.

    Only real exports are stored; nothing is sampled or estimated.
    """

    class Kind(models.TextChoices):
        QUERIES = "queries", "Queries"
        PAGES = "pages", "Pages"
        DATES = "dates", "Dates"

    provider = models.CharField(max_length=40, default="google_search_console_csv")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    start_date = models.DateField()
    end_date = models.DateField()
    source_filename = models.CharField(max_length=200, blank=True)
    row_count = models.PositiveIntegerField(default=0)
    imported_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-end_date", "-created_at"]


class SearchPerformanceRow(models.Model):
    report = models.ForeignKey(SearchPerformanceImport, on_delete=models.CASCADE, related_name="rows")
    key = models.CharField(max_length=500)  # query text, page URL or ISO date
    clicks = models.PositiveIntegerField(default=0)
    impressions = models.PositiveIntegerField(default=0)
    ctr = models.FloatField(default=0)
    position = models.FloatField(default=0)

    class Meta:
        ordering = ["-clicks", "-impressions"]
        indexes = [models.Index(fields=["report", "key"])]


class SEOTask(TimeStampedModel):
    """A piece of SEO work assigned to a team member.

    Deliberately separate from audit findings: completing a task records that the
    work was done and reviewed; whether the underlying SEO problem is gone is only
    ever decided by the audit (SEOIssue).
    """

    class Status(models.TextChoices):
        TO_DO = "to_do", "To do"
        IN_PROGRESS = "in_progress", "In progress"
        IN_REVIEW = "in_review", "In review"
        COMPLETED = "completed", "Completed"

    class Priority(models.TextChoices):
        LOW = "low", "Low"
        NORMAL = "normal", "Normal"
        HIGH = "high", "High"

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    path = models.CharField(max_length=300, blank=True, db_index=True, help_text="Page the task is about (optional).")
    issue = models.ForeignKey(SEOIssue, null=True, blank=True, on_delete=models.SET_NULL, related_name="tasks")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.TO_DO, db_index=True)
    priority = models.CharField(max_length=8, choices=Priority.choices, default=Priority.NORMAL)
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="seo_tasks")
    due_date = models.DateField(null=True, blank=True, db_index=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["status", "due_date", "-created_at"]
        indexes = [models.Index(fields=["assigned_to", "status"])]

    def __str__(self) -> str:
        return self.title


class SEOTaskComment(models.Model):
    """Internal team comment on a task (staff only; never public)."""

    task = models.ForeignKey(SEOTask, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
