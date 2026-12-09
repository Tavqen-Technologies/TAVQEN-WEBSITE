"""Validators for JSON list fields used across content models."""

from __future__ import annotations

from django.core.exceptions import ValidationError
from django.core.validators import URLValidator

_http_url = URLValidator(schemes=["http", "https"])


def validate_string_list(value) -> None:
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
        raise ValidationError("Must be a list of strings.")


def validate_link_list(value) -> None:
    """[{"label": str, "url": str, ...}] - social links and download links."""
    if not isinstance(value, list):
        raise ValidationError("Must be a list.")
    for item in value:
        if not isinstance(item, dict) or not item.get("url"):
            raise ValidationError("Each link requires a url.")
        if str(item["url"]).startswith("mailto:"):
            continue
        _http_url(item["url"])


def validate_feature_list(value) -> None:
    """[{"title": str, "description": str}]"""
    if not isinstance(value, list):
        raise ValidationError("Must be a list.")
    for item in value:
        if not isinstance(item, dict) or not str(item.get("title", "")).strip():
            raise ValidationError("Each entry requires a title.")


def validate_value_label_list(value) -> None:
    """[{"value": str, "label": str}] - short facts shown as stat tiles (max 6)."""
    if not isinstance(value, list):
        raise ValidationError("Must be a list.")
    if len(value) > 6:
        raise ValidationError("Use at most 6 entries.")
    for item in value:
        if not isinstance(item, dict) or not str(item.get("value", "")).strip() or not str(item.get("label", "")).strip():
            raise ValidationError("Each entry requires a value and a label.")


def validate_step_list(value) -> None:
    """[{"title": str, "description": str}] - ordered process steps (max 8)."""
    validate_feature_list(value)
    if len(value) > 8:
        raise ValidationError("Use at most 8 steps.")
