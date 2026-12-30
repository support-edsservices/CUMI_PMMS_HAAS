# backend/routes/history/utilization.py

from datetime import date, timedelta
from typing import Any, Literal

import pyodbc
from fastapi import APIRouter, Depends, HTTPException, Query, status

from config.db_config import db_cursor
from config.settings import DB_MASTER, MACHINE_MASTER_TABLE, READING_TYPE
from utils.day_hours import get_period_hours, get_shift_hours, optimizer_table_name
from utils.security import get_current_user

router = APIRouter(
    prefix="/api/history/utilization",
    tags=["Machine Utilization"],
)

MAX_RANGE_DAYS = 366


def _get_machines() -> list[dict[str, str]]:
    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"""
            SELECT [TAG_NO], [MachineName], [DisplayName]
            FROM dbo.[{MACHINE_MASTER_TABLE}]
            WHERE [TAG_NO] IS NOT NULL
            ORDER BY [order_no] ASC, [SL_NO] ASC;
            """
        )
        rows = cursor.fetchall()

    machines = []
    for row in rows:
        tag_no = str(row.TAG_NO).strip()
        name = (row.DisplayName or "").strip() or (row.MachineName or "").strip()
        machines.append({"id": tag_no, "name": name or f"Machine {tag_no}"})
    return machines


def _check_date_range(start_date: date, end_date: date) -> None:
    if end_date < start_date:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "End date must not be before the start date.")
    if (end_date - start_date).days >= MAX_RANGE_DAYS:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, f"Select at most {MAX_RANGE_DAYS} days."
        )


def _optimizer_unavailable(exc: pyodbc.Error) -> HTTPException:
    print(f"[OPTIMIZER DB ERROR] Utilization unavailable: {exc}")
    return HTTPException(
        status.HTTP_503_SERVICE_UNAVAILABLE,
        "Optimizer data is not available. Check that optimizerScript.py is running.",
    )


def _clock_time(value: timedelta) -> str:
    minutes = int(value.total_seconds() // 60) % (24 * 60)
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


@router.get("")
def get_utilization(
    start_date: date = Query(..., description="YYYY-MM-DD"),
    end_date: date = Query(..., description="YYYY-MM-DD"),
    group_by: Literal["day", "month"] = Query(default="day"),
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Running hours of every machine per day or month, from the optimizer tables (Day Overall).
    Utilization is hours / elapsedHours. elapsedHours is null for periods in the future.
    """
    _check_date_range(start_date, end_date)
    try:
        periods = get_period_hours(start_date, end_date, by_month=group_by == "month")
    except pyodbc.Error as exc:
        raise _optimizer_unavailable(exc)
    if periods is None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "The Day Overall shift is not entered. Add it in Configurations > Shift Entry.",
        )

    machines = _get_machines()
    return {
        "machines": machines,
        "rows": [
            {
                "period": p.period,
                "elapsedHours": p.elapsed_hours,
                "hours": {m["id"]: p.hours.get(optimizer_table_name(m["id"])) for m in machines},
            }
            for p in periods
        ],
    }


@router.get("/shifts")
def get_shift_report(
    start_date: date = Query(..., description="YYYY-MM-DD"),
    end_date: date = Query(..., description="YYYY-MM-DD, same as start_date for one day"),
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Running hours of every machine and shift, summed over the dates (Daily and Monthly report).
    Idle is elapsedHours - hours. Only shifts entered in Shift Entry are returned.
    """
    _check_date_range(start_date, end_date)
    try:
        shifts = get_shift_hours(start_date, end_date)
    except pyodbc.Error as exc:
        raise _optimizer_unavailable(exc)

    return {
        "shifts": [
            {
                "readingType": s.reading_type,
                "name": READING_TYPE[s.reading_type],
                "startTime": _clock_time(s.start),
                "endTime": _clock_time(s.start + s.duration),
                "endsNextDay": s.start + s.duration >= timedelta(days=1),
                "elapsedHours": s.elapsed_hours,
            }
            for s in shifts
        ],
        "machines": [
            {
                **machine,
                "hours": {
                    s.reading_type: s.hours.get(optimizer_table_name(machine["id"])) for s in shifts
                },
            }
            for machine in _get_machines()
        ],
    }
