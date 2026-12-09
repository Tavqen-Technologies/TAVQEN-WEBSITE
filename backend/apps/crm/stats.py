"""CRM overview figures. Every number is a database aggregate - nothing is estimated."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta

from django.db.models import Count
from django.db.models.functions import TruncDate, TruncMonth, TruncWeek

from .models import FollowUp, Lead, LeadActivity, LeadSource, LeadStatus
from .services import bucket_filter
from .timeutils import business_today, business_tz


def _start(d: date) -> datetime:
    return datetime.combine(d, time.min, tzinfo=business_tz())


def _periods(start: date, end: date, unit: str) -> list[date]:
    out, cur = [], start
    if unit == "week":
        cur = start - timedelta(days=start.weekday())
    elif unit == "month":
        cur = start.replace(day=1)
    while cur <= end:
        out.append(cur)
        if unit == "day":
            cur += timedelta(days=1)
        elif unit == "week":
            cur += timedelta(days=7)
        else:
            cur = (cur.replace(day=28) + timedelta(days=4)).replace(day=1)
    return out


def _series(qs, field: str, start: date, end: date, unit: str) -> list[dict]:
    trunc = {"day": TruncDate, "week": TruncWeek, "month": TruncMonth}[unit](field, tzinfo=business_tz())
    rows = qs.filter(**{f"{field}__gte": _start(start), f"{field}__lt": _start(end + timedelta(days=1))}) \
        .annotate(p=trunc).values("p").annotate(n=Count("id"))
    counts = {}
    for r in rows:
        p = r["p"]
        counts[p.date() if isinstance(p, datetime) else p] = r["n"]
    return [{"period": p.isoformat(), "count": counts.get(p, 0)} for p in _periods(start, end, unit)]


def overview(*, date_from: date | None, date_to: date | None, assigned_to=None, unassigned: bool = False) -> dict:
    leads = Lead.objects.filter(archived_at__isnull=True)
    if unassigned:
        leads = leads.filter(assigned_to__isnull=True)
    elif assigned_to is not None:
        leads = leads.filter(assigned_to=assigned_to)

    today = business_today()
    trend_to = date_to or today
    trend_from = date_from or (trend_to - timedelta(days=89))
    span = (trend_to - trend_from).days
    unit = "day" if span <= 31 else "week" if span <= 200 else "month"

    in_range = leads
    if date_from:
        in_range = in_range.filter(created_at__gte=_start(date_from))
    if date_to:
        in_range = in_range.filter(created_at__lt=_start(date_to + timedelta(days=1)))

    by_status = {r["status"]: r["n"] for r in in_range.values("status").annotate(n=Count("id"))}
    by_source = {r["source"]: r["n"] for r in in_range.values("source").annotate(n=Count("id"))}

    follow_ups = FollowUp.objects.filter(lead__archived_at__isnull=True)
    if unassigned:
        follow_ups = follow_ups.filter(assigned_to__isnull=True)
    elif assigned_to is not None:
        follow_ups = follow_ups.filter(assigned_to=assigned_to)
    activity_qs = LeadActivity.objects.filter(lead__in=leads).select_related("lead", "created_by").order_by("-created_at", "-id")[:10]
    due_list = (
        bucket_filter(follow_ups, "pending").filter(due_at__lt=_start(today + timedelta(days=1)))
        .select_related("lead", "assigned_to").order_by("due_at")[:8]
    )

    return {
        "range": {"from": date_from.isoformat() if date_from else None, "to": date_to.isoformat() if date_to else None},
        "total": sum(by_status.values()),
        "by_status": [{"status": s.value, "label": s.label, "count": by_status.get(s.value, 0)} for s in LeadStatus],
        "by_source": [{"source": s.value, "label": s.label, "count": by_source.get(s.value, 0)} for s in LeadSource],
        "follow_ups": {
            "overdue": bucket_filter(follow_ups, "overdue").count(),
            "today": bucket_filter(follow_ups, "today").count(),
            "upcoming": bucket_filter(follow_ups, "upcoming").count(),
        },
        "trend": {"unit": unit, "from": trend_from.isoformat(), "to": trend_to.isoformat(),
                  "points": _series(leads, "created_at", trend_from, trend_to, unit)},
        "won_lost": {
            "unit": unit,
            "won": _series(leads.filter(status=LeadStatus.WON), "won_at", trend_from, trend_to, unit),
            "lost": _series(leads.filter(status=LeadStatus.LOST), "lost_at", trend_from, trend_to, unit),
        },
        "due_follow_ups": due_list,
        "recent_activity": activity_qs,
    }
