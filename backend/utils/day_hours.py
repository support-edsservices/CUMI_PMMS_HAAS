# backend/utils/day_hours.py
"""Running hours of today and this month, from ShiftDetails and the optimizer tables."""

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


def _get_actual_hours(first_day: date, today: date) -> tuple[dict[str, float], dict[str, float]]:
    """Returns ({optimizer table: hours of today}, {optimizer table: hours from first_day to today})."""
    with db_cursor(database=DB_OPTIMIZER) as cursor:
        cursor.execute("SELECT name FROM sys.tables;")
        tables = [r.name for r in cursor.fetchall() if r.name.startswith(OPTIMIZER_TABLE_PREFIX)]
        if not tables:
            return {}, {}

        # The last condition leaves out empty rows (no data) and days where the counter was reset
        cursor.execute(
            " UNION ALL ".join(
                f"""
                SELECT '{table}',
                       SUM(CASE WHEN [timestamp] = ? THEN [EndReading] - [StartReading] END),
                       SUM([EndReading] - [StartReading])
                FROM dbo.[{table}]
                WHERE [timestamp] BETWEEN ? AND ? AND [ReadingType] = ?
                  AND [EndReading] >= [StartReading]
                """
                for table in tables
            ),
            (today, first_day, today, DAY_OVERALL) * len(tables),
        )
        rows = cursor.fetchall()

    # Readings are in seconds. A machine without data is left out.
    return (
        {table: round(day / 3600, 2) for table, day, _ in rows if day is not None},
        {table: round(total / 3600, 2) for table, _, total in rows if total is not None},
    )


@dataclass(frozen=True)
class RunningHours:
    """Hours of the current production day and month. The dictionaries are {optimizer table: hours}."""

    target_today: float | None = None  # Full length of the Day Overall shift
    elapsed_today: float | None = None  # From the start of the day until now
    elapsed_month: float | None = None  # From the start of the month until now
    today: dict[str, float] = field(default_factory=dict)
    month: dict[str, float] = field(default_factory=dict)


def get_running_hours(now: datetime | None = None) -> RunningHours:
    """
    Before the Day Overall start time (e.g. 06:00), the current production day is yesterday,
    so on the 1st at 02:00 the current month is still the previous month.
    """
    shift = _get_day_overall_shift()
    if shift is None:
        return RunningHours()

    start, duration = shift
    now = now or datetime.now()
    day = (now - start).date()
    elapsed = min(now - (datetime(day.year, day.month, day.day) + start), duration)

    try:
        today, month = _get_actual_hours(day.replace(day=1), day)
    except pyodbc.Error as exc:
        # The live pages must keep working when the optimizer has not created its database yet
        print(f"[OPTIMIZER DB ERROR] Actual hours unavailable: {exc}")
        today, month = {}, {}

    def hours(value: timedelta) -> float:
        return round(value.total_seconds() / 3600, 2)

    return RunningHours(
        target_today=hours(duration),
        elapsed_today=hours(elapsed),
        elapsed_month=hours((day.day - 1) * duration + elapsed),
        today=today,
        month=month,
    )
