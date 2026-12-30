# backend/routes/history/utilization.py

from datetime import date
from typing import Any, Literal

import pyodbc
from fastapi import APIRouter, Depends, HTTPException, Query, status

from config.db_config import db_cursor
from config.settings import DB_MASTER, MACHINE_MASTER_TABLE
from utils.day_hours import get_period_hours, optimizer_table_name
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
    if end_date < start_date:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "End date must not be before the start date.")
    if (end_date - start_date).days >= MAX_RANGE_DAYS:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, f"Select at most {MAX_RANGE_DAYS} days."
        )

    try:
        periods = get_period_hours(start_date, end_date, by_month=group_by == "month")
    except pyodbc.Error as exc:
        print(f"[OPTIMIZER DB ERROR] Utilization unavailable: {exc}")
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Optimizer data is not available. Check that optimizerScript.py is running.",
        )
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
