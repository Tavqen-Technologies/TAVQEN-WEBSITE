"""Proposal serializers.

* Input serializers validate types and ranges only; money is computed in
  pricing.py (any total in a request is ignored).
* ``client_document()`` is the single client-facing representation, used by
  the staff preview and the public proposal page alike, so the preview is
  exactly what the client sees. It never includes internal notes, CRM data or
  staff details.
"""

from __future__ import annotations

from decimal import Decimal

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.crm.serializers import StaffBrief, brief

from .outline import EXTRA_SECTIONS, clean_sections, document_outline
from .models import (
    Billing,
    DiscountType,
    LineItemCategory,
    Proposal,
    ProposalAccessLink,
    ProposalComment,
    ProposalSettings,
    ProposalStatusChange,
    ProposalTemplate,
    ProposalVersion,
    ResponseDecision,
    TaxRate,
)

TEXT_FIELDS = [
    "project_description", "scope_of_work", "technical_approach", "assumptions", "client_responsibilities",
    "timeline_summary", "payment_terms", "terms_and_conditions",
]
ACK_TEXT = (
    "I confirm that I have read this proposal and accept it on behalf of my organization. I understand that this "
    "online acceptance is recorded as a business response and is not a digital signature."
)


def validate_currency(value: str) -> str:
    value = (value or "").strip().upper()
    if len(value) != 3 or not value.isalpha():
        raise serializers.ValidationError("Use a 3-letter currency code such as INR, USD or EUR.")
    return value


def _text(max_length=20000, **kw):
    return serializers.CharField(required=False, allow_blank=True, max_length=max_length, **kw)


class LineItemInput(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    description = _text(5000)
    category = serializers.ChoiceField(choices=LineItemCategory.choices, default=LineItemCategory.SERVICE)
    quantity = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("1000000"))
    unit = _text(30)
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=Decimal("0"), max_value=Decimal("100000000000"))
    discount_percent = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=Decimal("0"), max_value=Decimal("100"), default=Decimal("0"))
    is_optional = serializers.BooleanField(default=False)
    billing = serializers.ChoiceField(choices=Billing.choices, default=Billing.ONE_TIME)


class DeliverableInput(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    description = _text(5000)
    quantity = _text(60)


class PhaseInput(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    description = _text(5000)
    duration = _text(60)
    sequence = _text(60)


class ScheduleInput(serializers.Serializer):
    description = serializers.CharField(max_length=200)
    percentage = serializers.DecimalField(max_digits=6, decimal_places=3, required=False, allow_null=True, min_value=Decimal("0.001"), max_value=Decimal("100"))
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, required=False, allow_null=True, min_value=Decimal("0.01"))
    due_condition = _text(200)

    def validate(self, attrs):
        if attrs.get("percentage") is None and attrs.get("amount") is None:
            raise serializers.ValidationError("Enter a percentage or an amount.")
        if attrs.get("percentage") is not None:
            attrs["amount"] = None  # derived from the total
        return attrs


class ContentSerializer(serializers.Serializer):
    """Proposal body shared by versions and templates (all optional here)."""

    title = serializers.CharField(max_length=200, required=False, allow_blank=True)
    project_description = _text()
    scope_of_work = _text()
    technical_approach = _text()
    assumptions = _text()
    client_responsibilities = _text()
    timeline_summary = _text()
    payment_terms = _text()
    terms_and_conditions = _text()
    sections = serializers.DictField(child=serializers.CharField(allow_blank=True, max_length=20000), required=False)
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True)
    discount_type = serializers.ChoiceField(choices=DiscountType.choices, default=DiscountType.NONE)
    discount_value = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=Decimal("0"), default=Decimal("0"))
    line_items = LineItemInput(many=True, required=False, max_length=200)
    deliverables = DeliverableInput(many=True, required=False, max_length=100)
    phases = PhaseInput(many=True, required=False, max_length=50)
    payment_schedule = ScheduleInput(many=True, required=False, max_length=20)
    tax_rates = serializers.ListField(child=serializers.IntegerField(min_value=1), required=False, max_length=5)

    def validate_currency(self, value):
        return validate_currency(value) if value else ""

    def validate_sections(self, value):
        unknown = sorted(set(value) - set(EXTRA_SECTIONS))
        if unknown:
            raise serializers.ValidationError(f"Unknown section: {', '.join(unknown)}.")
        return clean_sections(value)

    def validate_tax_rates(self, value):
        if len(set(value)) != len(value):
            raise serializers.ValidationError("Each tax can only be applied once.")
        return value

    def validate(self, attrs):
        if attrs.get("discount_type") == DiscountType.NONE:
            attrs["discount_value"] = Decimal("0")
        return attrs


class VersionInputSerializer(ContentSerializer):
    title = serializers.CharField(max_length=200)
    client_name = _text(160)
    client_company = _text(160)
    client_email = serializers.EmailField(required=False, allow_blank=True)
    valid_until = serializers.DateField(required=False, allow_null=True)
    currency = serializers.CharField(max_length=3)

    def validate_currency(self, value):
        return validate_currency(value)


# --- Read shapes ------------------------------------------------------------


def schedule_state(version: ProposalVersion) -> dict:
    items = list(version.payment_schedule.all())
    if not items:
        return {"mode": "none", "balanced": True, "allocated": "0.00"}
    pct = [i.percentage for i in items if i.percentage is not None]
    allocated = sum((i.amount for i in items), Decimal("0.00"))
    if len(pct) == len(items):
        return {"mode": "percentage", "balanced": sum(pct) == 100, "allocated": f"{allocated:.2f}", "percent_total": f"{sum(pct).normalize():f}"}
    return {"mode": "amount", "balanced": allocated == version.total, "allocated": f"{allocated:.2f}"}


def _dec(v) -> str:
    return f"{v:.2f}"


def _rate(v) -> str:
    return f"{v.normalize():f}"


def version_content(v: ProposalVersion) -> dict:
    """Plain content of a version (also used to clone versions and save templates)."""
    return {
        "title": v.title,
        **{f: getattr(v, f) for f in TEXT_FIELDS},
        "sections": clean_sections(v.sections),
        "currency": v.currency,
        "discount_type": v.discount_type,
        "discount_value": _dec(v.discount_value),
        "line_items": [{"name": i.name, "description": i.description, "category": i.category, "quantity": _dec(i.quantity),
                        "unit": i.unit, "unit_price": _dec(i.unit_price), "discount_percent": _dec(i.discount_percent),
                        "is_optional": i.is_optional, "billing": i.billing} for i in v.line_items.all()],
        "deliverables": [{"title": d.title, "description": d.description, "quantity": d.quantity} for d in v.deliverables.all()],
        "phases": [{"name": p.name, "description": p.description, "duration": p.duration, "sequence": p.sequence} for p in v.phases.all()],
        "payment_schedule": [{"description": s.description, "percentage": _rate(s.percentage) if s.percentage is not None else None,
                              "amount": None if s.percentage is not None else _dec(s.amount), "due_condition": s.due_condition}
                             for s in v.payment_schedule.all()],
        "tax_rates": [t.tax_rate_id for t in v.taxes.all() if t.tax_rate_id],
    }


def _item(i) -> dict:
    return {"name": i.name, "description": i.description, "category": i.category, "category_label": i.get_category_display(),
            "quantity": _dec(i.quantity), "unit": i.unit, "unit_price": _dec(i.unit_price), "discount_percent": _dec(i.discount_percent),
            "is_optional": i.is_optional, "billing": i.billing, "billing_label": i.get_billing_display(), "line_total": _dec(i.line_total)}


def pricing_block(v: ProposalVersion) -> dict:
    """``line_items`` are the items that make up the total. Optional and recurring
    items are listed separately and are never part of subtotal/total."""
    items = list(v.line_items.all())
    recurring = [i for i in items if i.billing != Billing.ONE_TIME and not i.is_optional]
    optional = [i for i in items if i.is_optional]
    recurring_totals: dict[str, Decimal] = {}
    for i in recurring:
        recurring_totals[i.billing] = recurring_totals.get(i.billing, Decimal("0.00")) + i.line_total
    cfg = ProposalSettings.load()
    return {
        "currency": v.currency,
        "line_items": [_item(i) for i in items if i.in_total],
        "recurring_items": [_item(i) for i in recurring],
        "recurring_totals": [{"billing": b.value, "label": b.label, "amount": _dec(recurring_totals[b.value])}
                             for b in Billing if b.value in recurring_totals],
        "optional_items": [_item(i) for i in optional],
        "tax_note": cfg.tax_note,
        "subtotal": _dec(v.subtotal),
        "discount_type": v.discount_type,
        "discount_value": _dec(v.discount_value),
        "discount_amount": _dec(v.discount_amount),
        "taxable_amount": _dec(v.taxable_amount),
        "taxes": [{"name": t.name, "rate": _rate(t.rate), "amount": _dec(t.amount)} for t in v.taxes.all()],
        "tax_total": _dec(v.tax_total),
        "total": _dec(v.total),
        "payment_schedule": [{"description": s.description, "percentage": _rate(s.percentage) if s.percentage is not None else None,
                              "amount": _dec(s.amount), "due_condition": s.due_condition} for s in v.payment_schedule.all()],
    }


def client_document(v: ProposalVersion) -> dict:
    """Everything the client may see - and nothing else."""
    from django.conf import settings

    from apps.cms.models import SiteSettings

    site = SiteSettings.load()
    cfg = ProposalSettings.load()
    return {
        "outline": document_outline(v),
        "proposal_number": v.proposal.proposal_number,
        "version_number": v.version_number,
        "title": v.title,
        "issued_on": (v.sent_at.date().isoformat() if v.sent_at else None),
        "valid_until": v.valid_until.isoformat() if v.valid_until else None,
        "client": {"name": v.client_name, "company": v.client_company, "email": v.client_email},
        "sections": [{"key": f, "text": getattr(v, f)} for f in TEXT_FIELDS if f not in {"payment_terms", "terms_and_conditions"}],
        "deliverables": [{"title": d.title, "description": d.description, "quantity": d.quantity} for d in v.deliverables.all()],
        "phases": [{"name": p.name, "description": p.description, "duration": p.duration, "sequence": p.sequence} for p in v.phases.all()],
        "pricing": pricing_block(v),
        "payment_terms": v.payment_terms,
        "terms_and_conditions": v.terms_and_conditions,
        "company": {"name": site.site_name or "Tavqen Technology", "legal_name": cfg.company_legal_name, "tax_id": cfg.company_tax_id,
                    "email": site.contact_email, "phone": site.phone, "address": site.address, "website": settings.SITE_URL},
        "acknowledgement_text": ACK_TEXT,
    }


class VersionSummarySerializer(serializers.ModelSerializer):
    response = serializers.SerializerMethodField()
    has_pdf = serializers.SerializerMethodField()
    created_by = serializers.SerializerMethodField()
    is_superseded = serializers.SerializerMethodField()

    class Meta:
        model = ProposalVersion
        fields = ["id", "version_number", "revision_reason", "title", "total", "currency", "valid_until", "locked_at", "sent_at",
                  "has_pdf", "is_superseded", "response", "created_by", "created_at"]

    def get_is_superseded(self, obj) -> bool:
        """A newer version replaced this one; its links no longer work."""
        return obj.proposal.current_version_id != obj.pk

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_response(self, obj):
        r = getattr(obj, "response", None)
        if r is None:
            return None
        return {"decision": r.decision, "decision_label": r.get_decision_display(), "responder_name": r.responder_name,
                "responder_email": r.responder_email, "comment": r.comment, "created_at": r.created_at}

    def get_has_pdf(self, obj) -> bool:
        return bool(obj.pdf_file)

    @StaffBrief
    def get_created_by(self, obj):
        return brief(obj.created_by)


class VersionDetailSerializer(VersionSummarySerializer):
    pricing = serializers.SerializerMethodField()
    content = serializers.SerializerMethodField()
    schedule = serializers.SerializerMethodField()

    class Meta(VersionSummarySerializer.Meta):
        fields = VersionSummarySerializer.Meta.fields + ["client_name", "client_company", "client_email", *TEXT_FIELDS, "pricing", "content",
                                                         "schedule", "pdf_sha256", "pdf_generated_at"]

    @extend_schema_field(serializers.DictField())
    def get_pricing(self, obj):
        return pricing_block(obj)

    @extend_schema_field(serializers.DictField())
    def get_content(self, obj):
        return version_content(obj)

    @extend_schema_field(serializers.DictField())
    def get_schedule(self, obj):
        return schedule_state(obj)


def _lead_brief(lead) -> dict:
    return {"id": lead.pk, "lead_number": lead.lead_number, "contact_name": lead.contact_name, "company_name": lead.company_name,
            "email": lead.email, "status": lead.status, "status_label": lead.get_status_display()}


class ProposalListSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    lead = serializers.SerializerMethodField()
    version_number = serializers.IntegerField(source="current_version.version_number", read_only=True, default=None)
    client_name = serializers.CharField(source="current_version.client_name", read_only=True, default="")
    client_company = serializers.CharField(source="current_version.client_company", read_only=True, default="")
    total = serializers.DecimalField(source="current_version.total", max_digits=14, decimal_places=2, read_only=True, default=None)
    currency = serializers.CharField(source="current_version.currency", read_only=True, default="")
    valid_until = serializers.DateField(source="current_version.valid_until", read_only=True, default=None)
    sent_at = serializers.DateTimeField(source="current_version.sent_at", read_only=True, default=None)

    class Meta:
        model = Proposal
        fields = ["id", "proposal_number", "title", "status", "status_label", "lead", "version_number", "client_name", "client_company",
                  "total", "currency", "valid_until", "sent_at", "created_at", "updated_at"]

    @extend_schema_field(serializers.DictField())
    def get_lead(self, obj):
        return _lead_brief(obj.lead)


class StatusChangeSerializer(serializers.ModelSerializer):
    changed_by = serializers.SerializerMethodField()
    version_number = serializers.IntegerField(source="version.version_number", read_only=True, default=None)
    to_label = serializers.CharField(source="get_to_status_display", read_only=True)

    class Meta:
        model = ProposalStatusChange
        fields = ["id", "version_number", "from_status", "to_status", "to_label", "reason", "changed_by", "actor_label", "created_at"]

    @StaffBrief
    def get_changed_by(self, obj):
        return brief(obj.changed_by)


class LinkSerializer(serializers.ModelSerializer):
    """Never includes the token or its hash."""

    version_number = serializers.IntegerField(source="version.version_number", read_only=True)
    delivery_label = serializers.CharField(source="get_delivery_status_display", read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    email = serializers.SerializerMethodField()

    class Meta:
        model = ProposalAccessLink
        fields = ["id", "version_number", "recipient_email", "expires_at", "revoked_at", "revoke_reason", "delivery_status", "delivery_label",
                  "email", "send_count", "last_sent_at", "first_viewed_at", "last_viewed_at", "view_count", "is_active", "created_at"]

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_email(self, obj):
        """What the mail provider last reported for this link's email (delivered, bounced ...).
        ``delivery_status`` only says whether the provider accepted it."""
        from apps.mailer import service as mailer

        e = mailer.latest_for(obj)
        if e is None:
            return None
        return {"status": e.status, "label": e.get_status_display(), "error": e.error, "at": e.last_event_at or e.accepted_at or e.created_at,
                "attached_pdf": e.has_attachment}


class CommentSerializer(serializers.ModelSerializer):
    version_number = serializers.IntegerField(source="version.version_number", read_only=True)

    class Meta:
        model = ProposalComment
        fields = ["id", "version_number", "name", "email", "message", "created_at"]


class ProposalCreateSerializer(serializers.Serializer):
    lead = serializers.IntegerField()
    template = serializers.IntegerField(required=False, allow_null=True)
    title = serializers.CharField(max_length=200, required=False, allow_blank=True)


class ProposalPatchSerializer(serializers.Serializer):
    internal_notes = serializers.CharField(required=False, allow_blank=True, max_length=20000)


class ProposalTransitionSerializer(serializers.Serializer):
    to_status = serializers.CharField(max_length=16)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class SendSerializer(serializers.Serializer):
    recipient_email = serializers.EmailField(required=False, allow_blank=True)
    message = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class ReviseSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=2000)


class SaveTemplateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    description = serializers.CharField(required=False, allow_blank=True, max_length=300)


class TemplateSerializer(serializers.ModelSerializer):
    created_by = serializers.SerializerMethodField()
    updated_by = serializers.SerializerMethodField()
    service_type_label = serializers.CharField(source="get_service_type_display", read_only=True)

    class Meta:
        model = ProposalTemplate
        fields = ["id", "name", "description", "service_type", "service_type_label", "is_active", "content", "created_by", "updated_by",
                  "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    @StaffBrief
    def get_created_by(self, obj):
        return brief(obj.created_by)

    @StaffBrief
    def get_updated_by(self, obj):
        return brief(obj.updated_by)

    def validate_content(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Template content must be an object.")
        s = ContentSerializer(data=value)
        s.is_valid(raise_exception=True)
        clean = {k: v for k, v in s.validated_data.items()}
        # Store JSON-safe values.
        clean["discount_value"] = str(clean.get("discount_value", "0"))
        clean["line_items"] = [{**i, "quantity": str(i["quantity"]), "unit_price": str(i["unit_price"]),
                                "discount_percent": str(i.get("discount_percent", "0"))} for i in clean.get("line_items", [])]
        clean["payment_schedule"] = [{**p, "percentage": str(p["percentage"]) if p.get("percentage") is not None else None,
                                      "amount": str(p["amount"]) if p.get("amount") is not None else None}
                                     for p in clean.get("payment_schedule", [])]
        if clean.get("tax_rates"):
            existing = set(TaxRate.objects.filter(pk__in=clean["tax_rates"]).values_list("pk", flat=True))
            if existing != set(clean["tax_rates"]):
                raise serializers.ValidationError({"tax_rates": "Unknown tax."})
        return clean


class TaxRateSerializer(serializers.ModelSerializer):
    rate = serializers.DecimalField(max_digits=6, decimal_places=3, min_value=Decimal("0"), max_value=Decimal("100"))

    class Meta:
        model = TaxRate
        fields = ["id", "name", "rate", "description", "is_active", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]


class SettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProposalSettings
        fields = ["default_currency", "default_validity_days", "link_expiry_days", "default_payment_terms", "default_terms_and_conditions",
                  "company_legal_name", "company_tax_id", "tax_note", "attach_pdf", "updated_at"]
        read_only_fields = ["updated_at"]

    def validate_default_currency(self, value):
        return validate_currency(value)


# --- Public -----------------------------------------------------------------


class RespondSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=ResponseDecision.choices)
    name = serializers.CharField(min_length=2, max_length=160)
    email = serializers.EmailField()
    comment = serializers.CharField(required=False, allow_blank=True, max_length=5000)
    acknowledged = serializers.BooleanField(default=False)

    def validate(self, attrs):
        if attrs["decision"] == ResponseDecision.ACCEPTED and not attrs.get("acknowledged"):
            raise serializers.ValidationError({"acknowledged": "Please confirm the acknowledgement to accept."})
        return attrs


class PublicCommentSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=160)
    email = serializers.EmailField()
    message = serializers.CharField(min_length=2, max_length=5000)
