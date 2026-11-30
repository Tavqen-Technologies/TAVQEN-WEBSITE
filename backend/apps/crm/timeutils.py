"""Business-time helpers for CRM date handling.

Timestamps are always stored timezone-aware (UTC, USE_TZ=True). "Today",
"overdue" and calendar dates in the CRM are evaluated in the business time
zone (settings.CRM_TIME_ZONE, default Asia/Kolkata) without changing the
site-wide TIME_ZONE that other modules rely on.
"""

from __future__ import annotations

from datetime import date, datetime
from functools import lru_cache
from zoneinfo import ZoneInfo

from django.conf import settings
from django.utils import timezone


@lru_cache(maxsize=4)
def _zone(name: str) -> ZoneInfo:
    return ZoneInfo(name)


def business_tz() -> ZoneInfo:
    return _zone(settings.CRM_TIME_ZONE)


def business_now() -> datetime:
    return timezone.localtime(timezone.now(), business_tz())


def business_today() -> date:
    return business_now().date()


def to_business(value: datetime) -> datetime:
    return timezone.localtime(value, business_tz())
