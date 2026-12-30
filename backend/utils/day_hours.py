# backend/utils/day_hours.py
"""Running hours per day and month, from ShiftDetails and the optimizer tables."""

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

import pyodbc

from config.db_config import db_cursor
from config.settings import (
    DB_MASTER,
    DB_OPTIMIZER,
    OPTIMIZER_TABLE_PREFIX,
    READING_TYPE,
    SHIFT_DETAILS_TABLE,
)

DAY_OVERALL = 1  # Key in READING_TYPE


def optimizer_table_name(tag_no: Any) -> str:
    return f"{OPTIMIZER_TABLE_PREFIX}{str(tag_no).strip()}"


def _get_day_overall_shift() -> tuple[timedelta, timedelta] | None:
    """Returns (start time, duration) of the Day Overall shift, or None if it is not entered."""
    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"""
            SELECT TOP 1 [shiftStartTimeHours], [shiftStartTimeMinutes],
                         [shiftEndTimeHours], [shiftEndTimeMinutes]
            FROM dbo.[{SHIFT_DETAILS_TABLE}]
            WHERE LOWER(LTRIM(RTRIM([Shiftname]))) = LOWER(?)
            ORDER BY [ID];
            """,
            (READING_TYPE[DAY_OVERALL],),
        )
        row = cursor.fetchone()

    if not row or None in tuple(row):
        return None
    start = timedelta(hours=row[0], minutes=row[1])
    duration = timedelta(hours=row[2], minutes=row[3]) - start
    if duration <= timedelta(0):
        duration += timedelta(days=1)  # Ends the next day
    return start, duration


def _get_run_seconds(first_day: date, last_day: date) -> dict[str, dict[date, int]]:
    """Returns {optimizer table: {day: running seconds}}. Days without data are left out."""
    with db_cursor(database=DB_OPTIMIZER) as cursor:
        cursor.execute("SELECT name FROM sys.tables;")
        tables = [r.name for r in cursor.fetchall() if r.name.startswith(OPTIMIZER_TABLE_PREFIX)]
        if not tables:
            return {}

        # The last condition leaves out empty rows (no data) and days where the counter was reset
        cursor.execute(
            " UNION ALL ".join(
                f"""
                SELECT '{table}', [timestamp], [EndReading] - [StartReading]
                FROM dbo.[{table}]
                WHERE [timestamp] BETWEEN ? AND ? AND [ReadingType] = ?
                  AND [EndReading] >= [StartReading]
                """
                for table in tables
            ),
            (first_day, last_day, DAY_OVERALL) * len(tables),
        )
        rows = cursor.fetchall()

    seconds: dict[str, dict[date, int]] = {}
    for table, day, run_seconds in rows:
        seconds.setdefault(table, {})[day] = run_seconds
    return seconds


def _hours(value: timedelta | int) -> float:
    seconds = value.total_seconds() if isinstance(value, timedelta) else value
    return round(seconds / 3600, 2)


def _current_day(start: timedelta, duration: timedelta, now: datetime) -> tuple[date, timedelta]:
    """
    Returns (current production day, time passed in it so far).
    Before the Day Overall start time (e.g. 06:00), the current production day is yesterday.
    """
    day = (now - start).date()
    return day, min(now - (datetime(day.year, day.month, day.day) + start), duration)


@dataclass(frozen=True)
class RunningHours:
    """Hours of the current production day and month. The dictionaries are {optimizer table: hours}."""

    target_today: float | None = None  # Full length of the Day Overall shift
    elapsed_today: float | None = None  # From the start of the day until now
    elapsed_month: float | None = None  # From the start of the month until now
    today: dict[str, float] = field(default_factory=dict)
    month: dict[str, float] = field(default_factory=dict)


def get_running_hours(now: datetime | None = None) -> RunningHours:
    shift = _get_day_overall_shift()
    if shift is None:
        return RunningHours()

    start, duration = shift
    day, elapsed = _current_day(start, duration, now or datetime.now())

    try:
        seconds = _get_run_seconds(day.replace(day=1), day)
    except pyodbc.Error as exc:
        # The live pages must keep working when the optimizer has not created its database yet
        print(f"[OPTIMIZER DB ERROR] Actual hours unavailable: {exc}")
        seconds = {}

    return RunningHours(
        target_today=_hours(duration),
        elapsed_today=_hours(elapsed),
        elapsed_month=_hours((day.day - 1) * duration + elapsed),
        today={table: _hours(days[day]) for table, days in seconds.items() if day in days},
        month={table: _hours(sum(days.values())) for table, days in seconds.items()},
    )


@dataclass
class PeriodHours:
    """One day ("2026-12-30") or one month ("2026-12")."""

    period: str
    elapsed_hours: float | None  # Time passed in the period until now, None when it is in the future
    hours: dict[str, float]  # {optimizer table: running hours}, a machine without data is left out


def get_period_hours(
    first_day: date, last_day: date, by_month: bool, now: datetime | None = None
) -> list[PeriodHours] | None:
    """Running hours for every day or month of a date range. None if Day Overall is not entered."""
    shift = _get_day_overall_shift()
    if shift is None:
        return None

    start, duration = shift
    today, elapsed_today = _current_day(start, duration, now or datetime.now())
    seconds = _get_run_seconds(first_day, min(last_day, today))

    periods: dict[str, list[date]] = {}
    for offset in range((last_day - first_day).days + 1):
        day = first_day + timedelta(days=offset)
        periods.setdefault(day.isoformat()[:7] if by_month else day.isoformat(), []).append(day)

    result = []
    for period, days in periods.items():
        started = [day for day in days if day <= today]
        elapsed = sum((elapsed_today if day == today else duration for day in started), timedelta(0))
        totals = {
            table: _hours(sum(by_day[day] for day in started if day in by_day))
            for table, by_day in seconds.items()
            if any(day in by_day for day in started)
        }
        result.append(PeriodHours(period, _hours(elapsed) if started else None, totals))
    return result
