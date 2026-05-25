"""
Scheduling helpers for recurring tasks.

`compute_next_run_at` returns the next scheduled execution time (UTC) for a
recurring task, anchored at 9:00 AM America/New_York. The anchor weekday
(weekly) and day-of-month (monthly) are taken from the input `from_dt`.
"""

from calendar import monthrange
from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

EASTERN = ZoneInfo("America/New_York")
SCHEDULED_HOUR_ET = 9

Recurrence = str


def _at_nine_am_et(year: int, month: int, day: int) -> datetime:
    """Build a 9:00 AM America/New_York datetime, clamping day-of-month."""
    last_day = monthrange(year, month)[1]
    clamped_day = min(max(day, 1), last_day)
    return datetime(
        year,
        month,
        clamped_day,
        SCHEDULED_HOUR_ET,
        0,
        0,
        0,
        tzinfo=EASTERN,
    )


def compute_next_run_at(
    recurrence: Recurrence, from_dt: Optional[datetime] = None
) -> datetime:
    """
    Return the next recurring run time strictly after `from_dt`, in UTC.

    - daily: next 09:00 ET > from_dt
    - weekly: next 09:00 ET > from_dt on the same weekday as from_dt
    - monthly: next 09:00 ET > from_dt on the same day-of-month as from_dt
      (clamped for short months, e.g. day 31 -> last day of month)
    """
    if from_dt is None:
        from_dt = datetime.now(timezone.utc)
    if from_dt.tzinfo is None:
        from_dt = from_dt.replace(tzinfo=timezone.utc)

    local = from_dt.astimezone(EASTERN)

    if recurrence == "daily":
        candidate = _at_nine_am_et(local.year, local.month, local.day)
        if candidate <= local:
            candidate = candidate + timedelta(days=1)
        return candidate.astimezone(timezone.utc)

    if recurrence == "weekly":
        candidate = _at_nine_am_et(local.year, local.month, local.day)
        if candidate <= local:
            candidate = candidate + timedelta(days=7)
        return candidate.astimezone(timezone.utc)

    if recurrence == "monthly":
        anchor_day = local.day
        candidate = _at_nine_am_et(local.year, local.month, anchor_day)
        if candidate <= local:
            if local.month == 12:
                next_year, next_month = local.year + 1, 1
            else:
                next_year, next_month = local.year, local.month + 1
            candidate = _at_nine_am_et(next_year, next_month, anchor_day)
        return candidate.astimezone(timezone.utc)

    raise ValueError(f"Unknown recurrence: {recurrence!r}")
