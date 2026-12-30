# backend/routes/history/timeline.py

from datetime import datetime, timedelta
from typing import Any

import pyodbc
from fastapi import APIRouter, Depends, HTTPException, Query, status

from config.db_config import db_cursor
from config.settings import DB_HISTORY, HISTORY_TABLE_PREFIX
from utils.run_status import derive_run_status
from utils.security import get_current_user

router = APIRouter(
    prefix="/api/history/timeline",
    tags=["Machine Timeline"],
)

MAX_MACHINES = 5
MAX_RANGE = timedelta(days=7)

# A reading counts until the next one, but at most this long. Longer gaps have no data.
MAX_GAP = timedelta(minutes=5)


def _get_segments(
    cursor: pyodbc.Cursor, table_name: str, start: datetime, end: datetime, now: datetime
) -> list[dict[str, Any]]:
    """Joins readings with the same status and program into segments. Gaps and Offline are left out."""
    # SQL Server does the joining, because one day has more than 4000 readings per machine
    cursor.execute(
        f"""
        WITH readings AS (
            SELECT [timestamp] AS ts,
                   ISNULL([RunStatus], '') AS run_status,
                   ISNULL([Program], '') AS program,
                   LAG([timestamp]) OVER (ORDER BY [timestamp]) AS prev_ts,
                   LAG(ISNULL([RunStatus], '')) OVER (ORDER BY [timestamp]) AS prev_status,
                   LAG(ISNULL([Program], '')) OVER (ORDER BY [timestamp]) AS prev_program
            FROM dbo.[{table_name}]
            WHERE [timestamp] > ? AND [timestamp] < ?
        ),
        numbered AS (
            SELECT ts, run_status, program,
                   SUM(CASE WHEN run_status = prev_status AND program = prev_program
                             AND ts <= DATEADD(SECOND, {int(MAX_GAP.total_seconds())}, prev_ts)
                            THEN 0 ELSE 1 END)
                   OVER (ORDER BY ts ROWS UNBOUNDED PRECEDING) AS block
            FROM readings
        )
        SELECT MIN(ts) AS first_ts, MAX(ts) AS last_ts, MIN(run_status) AS run_status, MIN(program) AS program
        FROM numbered
        GROUP BY block
        ORDER BY block;
        """,
        # Start a little earlier: the last reading before the range still counts at its beginning
        (start - MAX_GAP, end),
    )
    blocks = cursor.fetchall()

    segments: list[dict[str, Any]] = []
    for index, block in enumerate(blocks):
        seg_start = max(block.first_ts, start)
        seg_end = min(block.last_ts + MAX_GAP, end, now)
        if index + 1 < len(blocks):
            seg_end = min(seg_end, blocks[index + 1].first_ts)
        if seg_end <= seg_start:
            continue

        run_status = derive_run_status(block.run_status)
        if run_status == "Offline":
            continue
        previous = segments[-1] if segments else None
        if (
            previous
            and previous["end"] == seg_start
            and previous["status"] == run_status
            and previous["program"] == block.program
        ):
            previous["end"] = seg_end  # For example READY followed by FEED_HOLD, both are Idle
        else:
            segments.append(
                {"start": seg_start, "end": seg_end, "status": run_status, "program": block.program}
            )
    return segments


@router.get("")
def get_timeline(
    start: datetime = Query(..., description="Local time, YYYY-MM-DDTHH:MM"),
    end: datetime = Query(..., description="Local time, YYYY-MM-DDTHH:MM"),
    tag_no: list[str] = Query(..., description=f"Machine TAG_NO, repeat it for up to {MAX_MACHINES} machines"),
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Running / Idle / Stopped segments of each machine, from CUMI_Machine_History."""
    if len(tag_no) > MAX_MACHINES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Select at most {MAX_MACHINES} machines.")
    if end <= start:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The To time must be after the From time.")
    if end - start > MAX_RANGE:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Select at most {MAX_RANGE.days} days.")

    now = datetime.now()
    machines = []
    with db_cursor(database=DB_HISTORY) as cursor:
        cursor.execute("SELECT name FROM sys.tables;")
        existing_tables = {row.name for row in cursor.fetchall()}

        for tag in tag_no:
            # Only names of existing tables reach the SQL text. No table means no history yet.
            table_name = f"{HISTORY_TABLE_PREFIX}{tag.strip()}"
            segments = (
                _get_segments(cursor, table_name, start, end, now)
                if table_name in existing_tables
                else []
            )
            machines.append({"id": tag, "segments": segments})

    return {"start": start, "end": end, "machines": machines}
