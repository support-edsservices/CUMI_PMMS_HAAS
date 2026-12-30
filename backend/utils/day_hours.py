# backend/utils/day_hours.py
"""Today's target and actual running hours, from ShiftDetails and the optimizer tables."""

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


def _get_actual_hours(day: date) -> dict[str, float]:
    """Returns {optimizer table: running hours} for the Day Overall rows of one date."""
    with db_cursor(database=DB_OPTIMIZER) as cursor:
        cursor.execute("SELECT name FROM sys.tables;")
        tables = [r.name for r in cursor.fetchall() if r.name.startswith(OPTIMIZER_TABLE_PREFIX)]
        if not tables:
            return {}

        cursor.execute(
            " UNION ALL ".join(
                f"""
                SELECT '{table}', [StartReading], [EndReading] FROM dbo.[{table}]
                WHERE [timestamp] = ? AND [ReadingType] = ?
                """
                for table in tables
            ),
            (day, DAY_OVERALL) * len(tables),
        )
        rows = cursor.fetchall()

    # Readings are in seconds. Empty rows have no data, and a counter that went down was reset.
    return {
        table: round((end - start) / 3600, 2)
        for table, start, end in rows
        if start is not None and end is not None and end >= start
    }


def get_today_hours(now: datetime | None = None) -> tuple[float | None, dict[str, float]]:
    """
    Returns (target hours, {optimizer table: actual hours}) for the current production day.
    Before the Day Overall start time (e.g. 06:00), the current production day is yesterday.
    A machine without readings is missing from the dictionary.
    """
    shift = _get_day_overall_shift()
    if shift is None:
        return None, {}

    start, duration = shift
    day = ((now or datetime.now()) - start).date()
    target_hours = round(duration.total_seconds() / 3600, 2)
    try:
        return target_hours, _get_actual_hours(day)
    except pyodbc.Error as exc:
        # The live dashboard must keep working when the optimizer has not created its database yet
        print(f"[OPTIMIZER DB ERROR] Actual hours unavailable: {exc}")
        return target_hours, {}
