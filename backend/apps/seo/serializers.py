from __future__ import annotations

import json
import re

from rest_framework import serializers

from apps.cms.models import SEOSettings
from apps.media_library.models import MediaAsset
from apps.media_library.serializers import MediaField

from .models import RedirectRule, SEOGlobalSettings, SEOIssue, SEOTask, SEOTaskComment

TECHNICAL_FIELDS = ("noindex", "nofollow", "max_snippet", "max_image_preview", "max_video_preview", "canonical_url", "custom_json_ld")
EDITABLE_FIELDS = (
    "title", "description", "canonical_url", "og_image", "focus_keyword", "secondary_keywords", "notes", "noindex",
    "nofollow", "max_snippet", "max_image_preview", "max_video_preview", "og_title", "og_description", "og_type",
    "twitter_card", "twitter_title", "twitter_description", "twitter_image", "custom_json_ld",
)
MAX_JSON_LD_BYTES = 20_000


def validate_custom_json_ld(value):
    """Accepts an object, a list of objects, or JSON text. Returns parsed data or None."""
    if value in (None, "", [], {}):
        return None
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except json.JSONDecodeError as exc:
            raise serializers.ValidationError(f"Not valid JSON: {exc.msg} (line {exc.lineno}, column {exc.colno}).") from exc
    if len(json.dumps(value)) > MAX_JSON_LD_BYTES:
        raise serializers.ValidationError("Custom structured data is larger than 20 KB.")
    items = value if isinstance(value, list) else [value]
    if not items or not all(isinstance(i, dict) for i in items):
        raise serializers.ValidationError("Use a JSON-LD object or a list of objects.")
    for i in items:
        if not isinstance(i.get("@type"), (str, list)) or not i.get("@type"):
            raise serializers.ValidationError("Every block needs an @type, e.g. \"@type\": \"FAQPage\".")
        ctx = i.get("@context")
        if ctx is not None and ctx not in {"https://schema.org", "http://schema.org", "https://schema.org/", "http://schema.org/"}:
            raise serializers.ValidationError("@context must be https://schema.org.")
        if "@graph" in i:
            raise serializers.ValidationError("Use a list of blocks instead of @graph.")
    return value


class PageSEOWriteSerializer(serializers.ModelSerializer):
    og_image = MediaField()
    twitter_image = MediaField()
    custom_json_ld = serializers.JSONField(required=False, allow_null=True)
    secondary_keywords = serializers.ListField(
        child=serializers.CharField(max_length=120, allow_blank=False), required=False, max_length=20
    )

    class Meta:
        model = SEOSettings
        fields = list(EDITABLE_FIELDS)

    def validate_custom_json_ld(self, value):
        return validate_custom_json_ld(value)

    def validate_secondary_keywords(self, value):
        return list(dict.fromkeys(v.strip() for v in value if v.strip()))

    def validate_max_snippet(self, value):
        if value is not None and value < -1:
            raise serializers.ValidationError("Use -1 (no limit), 0 (no snippet) or a positive number of characters.")
        return value

    def validate_max_video_preview(self, value):
        if value is not None and value < -1:
            raise serializers.ValidationError("Use -1 (no limit), 0 or a number of seconds.")
        return value

    def validate_canonical_url(self, value):
        value = (value or "").strip()
        if value and not value.startswith(("https://", "http://")):
            raise serializers.ValidationError("Use a full URL starting with https://.")
        return value


def media_brief(m: MediaAsset | None) -> dict | None:
    if m is None:
        return None
    return {"id": m.pk, "url": m.file.url if m.file else "", "alt_text": m.alt_text, "width": m.width, "height": m.height}


def user_brief(u) -> dict | None:
    if u is None:
        return None
    return {"id": u.pk, "email": u.email, "name": u.get_full_name() or u.email}


def page_record_data(rec: SEOSettings | None) -> dict | None:
    if rec is None:
        return None
    data = {f: getattr(rec, f) for f in EDITABLE_FIELDS if f not in {"og_image", "twitter_image"}}
    data.update({
        "id": rec.pk,
        "path": rec.path,
        "og_image": media_brief(rec.og_image),
        "twitter_image": media_brief(rec.twitter_image),
        "workflow_status": rec.workflow_status,
        "has_unpublished_changes": rec.working_differs_from_live() if rec.workflow_status != SEOSettings.Workflow.PUBLISHED else False,
        "is_live": bool(rec.live),
        "assigned_to": user_brief(rec.assigned_to),
        "created_by": user_brief(rec.created_by),
        "updated_by": user_brief(rec.updated_by),
        "approved_by": user_brief(rec.approved_by),
        "published_by": user_brief(rec.published_by),
        "submitted_at": rec.submitted_at,
        "approved_at": rec.approved_at,
        "published_at": rec.published_at,
        "created_at": rec.created_at,
        "updated_at": rec.updated_at,
    })
    return data


class RedirectRuleSerializer(serializers.ModelSerializer):
    created_by_email = serializers.CharField(source="created_by.email", read_only=True, default="")
    updated_by_email = serializers.CharField(source="updated_by.email", read_only=True, default="")
    type_label = serializers.CharField(source="get_redirect_type_display", read_only=True)
    confirm = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = RedirectRule
        fields = [
            "id", "source_path", "destination", "redirect_type", "type_label", "is_active", "note", "hit_count",
            "last_hit_at", "created_by_email", "updated_by_email", "created_at", "updated_at", "confirm",
        ]
        read_only_fields = ["hit_count", "last_hit_at", "created_at", "updated_at"]
        # Uniqueness is checked (with a clearer message) in validate().
        extra_kwargs = {"source_path": {"validators": []}}

    def validate(self, attrs):
        from . import engine
        from .redirects import validate_redirect

        inst = self.instance
        source = attrs.get("source_path", inst.source_path if inst else "")
        destination = attrs.get("destination", inst.destination if inst else "")
        rtype = attrs.get("redirect_type", inst.redirect_type if inst else RedirectRule.Type.PERMANENT)
        g = SEOGlobalSettings.load()
        public_paths = {e.path: e.label for e in engine.build_inventory(include_custom=False) if e.public}
        result = validate_redirect(
            source, destination, rtype, instance_id=inst.pk if inst else None,
            allowed_hosts=g.redirect_allowed_hosts, base=g.base_url, public_paths=public_paths,
        )
        if result["errors"]:
            raise serializers.ValidationError(result["errors"])
        dup = RedirectRule.objects.filter(source_path=result["source"])
        if inst:
            dup = dup.exclude(pk=inst.pk)
        if dup.exists():
            raise serializers.ValidationError({"source_path": "A redirect for this path already exists. Edit that rule instead."})
        live_page = result["source"] in public_paths
        if live_page and attrs.get("is_active", inst.is_active if inst else True) and not attrs.get("confirm"):
            raise serializers.ValidationError({
                "confirm": f"{result['source']} is a live page. Confirm that visitors should be redirected away from it."
            })
        attrs.pop("confirm", None)
        attrs["source_path"] = result["source"]
        attrs["destination"] = result["destination"]
        self.context["warnings"] = result["warnings"]
        return attrs


class SEOIssueSerializer(serializers.ModelSerializer):
    assigned_to_email = serializers.CharField(source="assigned_to.email", read_only=True, default="")
    severity_label = serializers.CharField(source="get_severity_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    check = serializers.SerializerMethodField()

    class Meta:
        model = SEOIssue
        fields = [
            "id", "key", "code", "check", "severity", "severity_label", "path", "page_label", "page_kind", "page_status",
            "message", "details", "status", "status_label", "ignore_reason", "assigned_to", "assigned_to_email",
            "first_seen", "last_seen", "resolved_at", "updated_at",
        ]
        read_only_fields = [
            "key", "code", "severity", "path", "page_label", "page_kind", "page_status", "message", "details",
            "first_seen", "last_seen", "resolved_at", "updated_at",
        ]

    def get_check(self, obj) -> dict:
        from .audit import CHECKS

        meta = CHECKS.get(obj.code, {})
        return {k: meta.get(k, "") for k in ("title", "why", "fix", "category")}

    def validate(self, attrs):
        status = attrs.get("status")
        if status == SEOIssue.Status.IGNORED and not (attrs.get("ignore_reason") or (self.instance and self.instance.ignore_reason)).strip():
            raise serializers.ValidationError({"ignore_reason": "Explain why this issue is being ignored."})
        return attrs


HOST_RE = re.compile(r"^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$")
TOKEN_RE = re.compile(r"^[A-Za-z0-9_\-=.:]{0,120}$")


class SEOGlobalSettingsSerializer(serializers.ModelSerializer):
    organization_logo = MediaField()
    confirm = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = SEOGlobalSettings
        fields = [
            "canonical_domain", "title_template", "default_max_snippet", "default_max_image_preview",
            "default_max_video_preview", "discourage_indexing", "organization_name", "organization_legal_name",
            "organization_description", "organization_logo", "include_contact_point", "twitter_site",
            "bing_site_verification", "google_analytics_id", "sitemap_include_products", "sitemap_include_projects",
            "sitemap_include_jobs", "sitemap_include_legal", "redirect_allowed_hosts", "updated_at", "confirm",
        ]
        read_only_fields = ["updated_at"]

    def validate_canonical_domain(self, value):
        value = (value or "").strip().rstrip("/")
        if not value:
            return value
        if not re.match(r"^https?://[^/\s?#]+$", value):
            raise serializers.ValidationError("Use the site origin only, e.g. https://tavqen.com (no path).")
        if value.startswith("http://") and not re.match(r"^http://(localhost|127\.0\.0\.1)(:\d+)?$", value):
            raise serializers.ValidationError("Use https:// for the public domain.")
        return value

    def validate_title_template(self, value):
        if "{title}" not in value:
            raise serializers.ValidationError("The template must contain {title}.")
        if re.search(r"\{(?!title\}|site_name\})[^}]*\}", value):
            raise serializers.ValidationError("Only {title} and {site_name} are supported.")
        return value

    def validate_google_analytics_id(self, value):
        value = (value or "").strip().upper()
        if value and not re.match(r"^G-[A-Z0-9]{4,15}$", value):
            raise serializers.ValidationError("Enter a GA4 measurement ID such as G-AB12CD34EF.")
        return value

    def validate_twitter_site(self, value):
        value = (value or "").strip()
        if value and not re.match(r"^@?[A-Za-z0-9_]{1,15}$", value):
            raise serializers.ValidationError("Enter a handle such as @tavqen.")
        return ("@" + value.lstrip("@")) if value else value

    def validate_bing_site_verification(self, value):
        if not TOKEN_RE.match(value or ""):
            raise serializers.ValidationError("Paste only the content value of the verification meta tag.")
        return value

    def validate_redirect_allowed_hosts(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Must be a list of host names.")
        hosts = []
        for h in value:
            h = str(h).strip().lower()
            if not h:
                continue
            if not HOST_RE.match(h):
                raise serializers.ValidationError(f"“{h}” is not a valid host name (no https:// or paths).")
            hosts.append(h)
        return list(dict.fromkeys(hosts))

    def validate(self, attrs):
        turning_on = attrs.get("discourage_indexing") and not (self.instance and self.instance.discourage_indexing)
        if turning_on and not attrs.get("confirm"):
            raise serializers.ValidationError({
                "confirm": "Discouraging indexing adds noindex to every page of the site. Confirm to continue."
            })
        attrs.pop("confirm", None)
        return attrs


class SEOTaskCommentSerializer(serializers.ModelSerializer):
    author = serializers.SerializerMethodField()

    class Meta:
        model = SEOTaskComment
        fields = ["id", "author", "body", "created_at"]

    def get_author(self, obj) -> dict | None:
        return user_brief(obj.author)


class SEOTaskSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    priority_label = serializers.CharField(source="get_priority_display", read_only=True)
    assigned_to_detail = serializers.SerializerMethodField()
    created_by = serializers.SerializerMethodField()
    completed_by = serializers.SerializerMethodField()
    issue_detail = serializers.SerializerMethodField()
    comment_count = serializers.IntegerField(read_only=True, default=0)
    overdue = serializers.SerializerMethodField()

    class Meta:
        model = SEOTask
        fields = [
            "id", "title", "description", "path", "issue", "issue_detail", "status", "status_label", "priority", "priority_label",
            "assigned_to", "assigned_to_detail", "due_date", "overdue", "created_by", "created_at", "updated_at",
            "submitted_at", "completed_at", "completed_by", "comment_count",
        ]
        read_only_fields = ["status", "created_at", "updated_at", "submitted_at", "completed_at"]

    def get_assigned_to_detail(self, obj):
        return user_brief(obj.assigned_to)

    def get_created_by(self, obj):
        return user_brief(obj.created_by)

    def get_completed_by(self, obj):
        return user_brief(obj.completed_by)

    def get_overdue(self, obj) -> bool:
        from django.utils import timezone

        return bool(obj.due_date and obj.status != SEOTask.Status.COMPLETED and obj.due_date < timezone.localdate())

    def get_issue_detail(self, obj) -> dict | None:
        """The audit's own verdict on the linked issue - independent of the task status."""
        i = obj.issue
        if i is None:
            return None
        from .audit import CHECKS

        return {"id": i.pk, "code": i.code, "title": CHECKS.get(i.code, {}).get("title", i.code), "path": i.path,
                "severity": i.severity, "status": i.status, "status_label": i.get_status_display()}

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Describe the task.")
        return value

    def validate_assigned_to(self, value):
        from apps.core.access import has_perm

        if value is not None and (not value.is_active or not has_perm(value, "seo.edit")):
            raise serializers.ValidationError("Assign SEO tasks to an active staff member who can edit SEO.")
        return value

    def validate_path(self, value):
        from . import engine

        value = (value or "").strip()
        if not value:
            return ""
        path = engine.normalize_path(value)
        if engine.entry_for_path(path) is None and not SEOSettings.objects.filter(path=path).exists():
            raise serializers.ValidationError("No page exists at this address.")
        return path

    def validate(self, attrs):
        issue = attrs.get("issue")
        if issue is not None and not attrs.get("path") and not (self.instance and self.instance.path):
            attrs["path"] = issue.path if issue.page_kind != "redirect" else ""
        return attrs
