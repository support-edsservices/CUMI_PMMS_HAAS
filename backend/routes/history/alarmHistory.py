# backend/routes/history/alarmHistory.py

from collections import Counter
from datetime import datetime, timedelta, timezone
import re
from typing import Any

from fastapi import APIRouter, Depends, Query

from config.db_config import db_cursor
from config.settings import ALARM_HISTORY, DB_MASTER, MACHINE_MASTER_TABLE
from utils.security import get_current_user

router = APIRouter(
    prefix="/api/history/alarms",
    tags=["Alarm History & Analytics"],
)

IST_TZ = timezone(timedelta(hours=5, minutes=30))
MONTH_NAMES = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]


def _sanitize_tag_for_table(tag_no: str) -> str:
    """
    Builds the dynamic table name S1N{TAG_NO}.
    Strips any unsafe characters so SQL identifiers remain strictly alphanumeric/underscore.
    """
    clean_tag = re.sub(r"[^A-Za-z0-9_]", "", tag_no.strip())
    return f"S1N{clean_tag}"


def _parse_datetime(val: Any) -> datetime | None:
    """Parses SQL Server datetime objects or ISO strings safely."""
    if val is None:
        return None
    if isinstance(val, datetime):
        return val
    text = str(val).strip()
    if not text:
        return None
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        for fmt in (
            "%Y-%m-%d %H:%M:%S.%f",
            "%Y-%m-%d %H:%M:%S",
            "%d-%m-%Y %H:%M:%S",
            "%d-%m-%Y %I:%M:%S %p",
        ):
            try:
                return datetime.strptime(text, fmt)
            except ValueError:
                continue
    return None


def _to_ist_naive(dt: datetime | None) -> datetime | None:
    """Normalizes a datetime to IST wall-clock time."""
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(IST_TZ).replace(tzinfo=None)
    return dt


def _format_ist_display(dt: datetime | None) -> str:
    if dt is None:
        return "—"
    return dt.strftime("%d-%m-%Y %I:%M:%S %p IST")


def _format_duration(start_dt: datetime | None, end_dt: datetime | None, is_closed: bool) -> str:
    if not is_closed or end_dt is None:
        return "Ongoing"
    if start_dt is None:
        return "—"
    diff_seconds = max(0, int((end_dt - start_dt).total_seconds()))
    hours, rem = divmod(diff_seconds, 3600)
    minutes, seconds = divmod(rem, 60)
    if hours > 0:
        return f"{hours:02d}h {minutes:02d}m {seconds:02d}s"
    return f"{minutes:02d}m {seconds:02d}s"


def _infer_severity(alarm_num: str, message: str) -> str:
    msg_upper = message.upper()
    if any(k in msg_upper for k in ("EMERGENCY", "E-STOP", "SERVO", "OVERLOAD", "OVERHEAT", "FAULT", "CRITICAL")):
        return "CRITICAL"
    if any(k in msg_upper for k in ("LOW", "WARNING", "PRESSURE", "DROP", "TIMEOUT")):
        return "WARNING"
    return "INFO"


def _get_configured_machines() -> list[dict[str, Any]]:
    """Fetches all configured machines from MachineMaster."""
    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"""
            SELECT [SL_NO], [TAG_NO], [order_no], [MachineName], [DisplayName]
            FROM dbo.[{MACHINE_MASTER_TABLE}]
            ORDER BY [order_no] ASC, [SL_NO] ASC;
            """
        )
        rows = cursor.fetchall()

    machines: list[dict[str, Any]] = []
    for row in rows:
        sl_no = int(row.SL_NO)
        tag_no = str(row.TAG_NO).strip() if row.TAG_NO is not None else str(sl_no)
        machine_name = str(row.MachineName).strip() if row.MachineName else ""
        display_name = str(row.DisplayName).strip() if row.DisplayName else ""
        primary_name = display_name or machine_name or f"Machine {tag_no}"

        machines.append(
            {
                "sl_no": sl_no,
                "tagNo": tag_no,
                "tableName": _sanitize_tag_for_table(tag_no),
                "machineName": machine_name,
                "displayName": display_name,
                "primaryName": primary_name,
            }
        )
    return machines


def _get_existing_alarm_tables() -> set[str]:
    """Lists existing S1N* tables inside ALARM_HISTORY database."""
    with db_cursor(database=ALARM_HISTORY) as cursor:
        cursor.execute(
            """
            SELECT TABLE_NAME
            FROM INFORMATION_SCHEMA.TABLES
            WHERE TABLE_SCHEMA = 'dbo' AND TABLE_TYPE = 'BASE TABLE';
            """
        )
        return {str(r.TABLE_NAME).upper() for r in cursor.fetchall()}


def _query_machine_alarms(
    machine: dict[str, Any],
    existing_tables: set[str],
    start_dt: datetime | None = None,
    end_dt: datetime | None = None,
    status_filter: str = "ALL",
) -> list[dict[str, Any]]:
    """Queries [ALARM_HISTORY].[dbo].[S1N{TAG_NO}] for a single machine."""
    table_name = machine["tableName"]
    if table_name.upper() not in existing_tables:
        return []

    where_clauses: list[str] = []
    params: list[Any] = []

    if start_dt is not None:
        where_clauses.append("[timestamp] >= ?")
        params.append(start_dt)
    if end_dt is not None:
        where_clauses.append("[timestamp] <= ?")
        params.append(end_dt)

    status_norm = status_filter.strip().upper()
    if status_norm == "ACTIVE":
        where_clauses.append("ISNULL([isClosed], 0) = 0")
    elif status_norm == "CLEARED":
        where_clauses.append("ISNULL([isClosed], 0) = 1")

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    sql = f"""
        SELECT [id], [timestamp], [timestamp_utc], [alarmNumber],
               [alarmmessage], [isClosed], [closed_at_ist]
        FROM [{ALARM_HISTORY}].[dbo].[{table_name}]
        {where_sql}
        ORDER BY [timestamp] DESC;
    """

    with db_cursor(database=ALARM_HISTORY) as cursor:
        cursor.execute(sql, tuple(params))
        rows = cursor.fetchall()

    results: list[dict[str, Any]] = []
    for r in rows:
        raw_ist = _to_ist_naive(_parse_datetime(r.timestamp))
        if raw_ist is None:
            raw_utc = _parse_datetime(r.timestamp_utc)
            if raw_utc is not None:
                if raw_utc.tzinfo is None:
                    raw_utc = raw_utc.replace(tzinfo=timezone.utc)
                raw_ist = _to_ist_naive(raw_utc)

        closed_ist = _to_ist_naive(_parse_datetime(r.closed_at_ist))
        is_closed = bool(r.isClosed) if r.isClosed is not None else False
        alarm_num = str(r.alarmNumber).strip() if r.alarmNumber is not None else ""
        alarm_msg = str(r.alarmmessage).strip() if r.alarmmessage is not None else "Unknown Alarm"

        results.append(
            {
                "id": f"{table_name}-{r.id}",
                "rawId": int(r.id),
                "tableName": table_name,
                "sl_no": machine["sl_no"],
                "tagNo": machine["tagNo"],
                "machineName": machine["primaryName"],
                "subMachineName": machine["machineName"],
                "alarmNumber": alarm_num,
                "message": alarm_msg,
                "severity": _infer_severity(alarm_num, alarm_msg),
                "status": "Cleared" if is_closed else "Active",
                "isClosed": is_closed,
                "triggeredAtIST": _format_ist_display(raw_ist),
                "clearedAtIST": _format_ist_display(closed_ist) if is_closed else "—",
                "duration": _format_duration(raw_ist, closed_ist, is_closed),
                "isoDate": raw_ist.strftime("%Y-%m-%d") if raw_ist else "",
                "_dt": raw_ist,
            }
        )
    return results


# ===========================================================================
# 1. TABLE VIEW ENDPOINT (Used by AlarmHistoryPage - page_3.tsx)
# ===========================================================================
@router.get("/records")
def get_alarm_history_records(
    start_date: str | None = Query(default=None, description="YYYY-MM-DD"),
    end_date: str | None = Query(default=None, description="YYYY-MM-DD"),
    tag_no: str = Query(default="ALL", description="Machine TAG_NO or ALL"),
    status: str = Query(default="ALL", description="ALL | Active | Cleared"),
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    machines = _get_configured_machines()
    existing_tables = _get_existing_alarm_tables()

    start_dt: datetime | None = None
    end_dt: datetime | None = None

    if start_date:
        parsed_start = _parse_datetime(f"{start_date.strip()} 00:00:00")
        if parsed_start:
            start_dt = parsed_start
    if end_date:
        parsed_end = _parse_datetime(f"{end_date.strip()} 23:59:59.997")
        if parsed_end:
            end_dt = parsed_end

    target_machines = (
        machines
        if tag_no.strip().upper() == "ALL"
        else [m for m in machines if m["tagNo"] == tag_no.strip()]
    )

    all_records: list[dict[str, Any]] = []
    for m in target_machines:
        all_records.extend(
            _query_machine_alarms(
                machine=m,
                existing_tables=existing_tables,
                start_dt=start_dt,
                end_dt=end_dt,
                status_filter=status,
            )
        )

    # Sort descending by triggered timestamp across all machines
    all_records.sort(
        key=lambda x: x["_dt"] or datetime.min,
        reverse=True,
    )
    for rec in all_records:
        rec.pop("_dt", None)

    return {
        "machines": [
            {
                "sl_no": m["sl_no"],
                "tagNo": m["tagNo"],
                "machineName": m["primaryName"],
                "tableName": m["tableName"],
            }
            for m in machines
        ],
        "records": all_records,
        "total": len(all_records),
    }


# ===========================================================================
# 2. GRAPHICAL ANALYTICS ENDPOINT (Used by AlarmGraphicalAnalyticsPage)
# ===========================================================================
@router.get("/analytics")
def get_alarm_graphical_analytics(
    year: int = Query(..., ge=2000, le=2100),
    month: int = Query(..., ge=1, le=12),
    chosen_date: str = Query(..., description="YYYY-MM-DD"),
    tag_no: str = Query(default="ALL", description="Machine TAG_NO or ALL"),
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    machines = _get_configured_machines()
    existing_tables = _get_existing_alarm_tables()

    target_machines = (
        machines
        if tag_no.strip().upper() == "ALL"
        else [m for m in machines if m["tagNo"] == tag_no.strip()]
    )

    # Fetch full selected year (+ chosen_date if it falls in another year)
    parsed_chosen = _parse_datetime(f"{chosen_date.strip()} 00:00:00")
    min_year = min(year, parsed_chosen.year) if parsed_chosen else year
    max_year = max(year, parsed_chosen.year) if parsed_chosen else year

    range_start = datetime(min_year, 1, 1, 0, 0, 0)
    range_end = datetime(max_year, 12, 31, 23, 59, 59, 997000)

    events: list[dict[str, Any]] = []
    for m in target_machines:
        events.extend(
            _query_machine_alarms(
                machine=m,
                existing_tables=existing_tables,
                start_dt=range_start,
                end_dt=range_end,
                status_filter="ALL",
            )
        )

    # 1. Year Month-Wise Counts (Jan - Dec)
    month_counts = [0] * 12
    # 2. Day-Wise Counts for (year, month)
    if month == 12:
        days_in_month = (datetime(year + 1, 1, 1) - datetime(year, 12, 1)).days
    else:
        days_in_month = (datetime(year, month + 1, 1) - datetime(year, month, 1)).days
    day_counts = [0] * days_in_month

    # 3. Chosen Date Breakdown (by alarm message / category)
    chosen_date_clean = chosen_date.strip()
    chosen_date_events: list[dict[str, Any]] = []
    month_alarm_counter: Counter[tuple[str, str]] = Counter()

    for ev in events:
        dt: datetime | None = ev.get("_dt")
        if dt is None:
            continue

        if dt.year == year:
            month_counts[dt.month - 1] += 1
            if dt.month == month and 1 <= dt.day <= days_in_month:
                day_counts[dt.day - 1] += 1
                month_alarm_counter[(ev["alarmNumber"], ev["message"])] += 1

        if ev["isoDate"] == chosen_date_clean:
            chosen_date_events.append(ev)

    # Top recurring alarm in selected month
    if month_alarm_counter:
        (top_num, top_title), top_count = month_alarm_counter.most_common(1)[0]
    else:
        top_num, top_title, top_count = "-", "None", 0

    # Category / Alarm-Type breakdown for chosen_date
    cat_counter: Counter[str] = Counter()
    for ev in chosen_date_events:
        label = (
            f"#{ev['alarmNumber']} {ev['message']}"
            if ev["alarmNumber"]
            else ev["message"]
        )
        cat_counter[label] += 1

    chosen_total = len(chosen_date_events)
    category_rows = [
        {
            "category": cat,
            "count": count,
            "pct": round((count / chosen_total) * 100) if chosen_total > 0 else 0,
        }
        for cat, count in cat_counter.most_common()
    ]

    return {
        "machines": [
            {
                "sl_no": m["sl_no"],
                "tagNo": m["tagNo"],
                "machineName": m["primaryName"],
            }
            for m in machines
        ],
        "kpis": {
            "todayTotal": chosen_total,
            "monthTotal": month_counts[month - 1],
            "topAlarm": {
                "num": top_num,
                "title": top_title,
                "count": top_count,
            },
        },
        "dayWise": [
            {"day": idx + 1, "count": cnt}
            for idx, cnt in enumerate(day_counts)
        ],
        "monthWise": [
            {"monthIndex": idx + 1, "label": MONTH_NAMES[idx], "count": cnt}
            for idx, cnt in enumerate(month_counts)
        ],
        "categoryBreakdown": {
            "total": chosen_total,
            "rows": category_rows,
        },
    }