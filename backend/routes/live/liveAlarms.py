# backend/routes/live/liveAlarms.py

from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends

from config.db_config import db_cursor
from config.settings import DB_MASTER, MACHINE_MASTER_TABLE, ONLINE_JSON_PATH
from utils.security import get_current_user

router = APIRouter(
    prefix="/api/live/alarms",
    tags=["Live Machine Alarms"],
)

IST_TZ = timezone(timedelta(hours=5, minutes=30))


def _format_utc_to_ist(raw_ts: str) -> str:
    """Converts an ISO-8601 UTC timestamp (e.g. 2026-11-28T04:56:24.093Z) to IST."""
    ts = raw_ts.strip()
    if not ts:
        return ""
    try:
        normalized = ts.replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        ist_dt = dt.astimezone(IST_TZ)
        return ist_dt.strftime("%d-%m-%Y %I:%M:%S %p IST")
    except Exception:
        return ts


def _read_machine_json(sl_no: int) -> dict[str, Any] | None:
    """Reads <ONLINE_JSON_PATH>/<sl_no>.json strictly by Master Table SL_NO."""
    json_file: Path = Path(ONLINE_JSON_PATH) / f"{sl_no}.json"
    if not json_file.exists() or not json_file.is_file():
        return None
    try:
        with json_file.open("r", encoding="utf-8-sig") as f:
            return json.load(f)
    except Exception:
        return None


@router.get("")
def get_all_live_alarms(
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Fetches all machines configured in dbo.MachineMaster, reads their live
    MTConnect JSON files, and aggregates ActiveAlarms with IST timestamps.
    """
    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"""
            SELECT [SL_NO], [TAG_NO], [order_no], [MachineName],
                   [DisplayName], [ip_address], [PORT_NO]
            FROM dbo.[{MACHINE_MASTER_TABLE}]
            ORDER BY [order_no] ASC, [SL_NO] ASC;
            """
        )
        rows = cursor.fetchall()

    alarm_rows: list[dict[str, Any]] = []
    offline_machines: list[dict[str, Any]] = []

    for row in rows:
        sl_no = int(row.SL_NO)
        tag_no = str(row.TAG_NO).strip() if row.TAG_NO else f"M-{sl_no}"
        machine_name = str(row.MachineName).strip() if row.MachineName else ""
        display_name = str(row.DisplayName).strip() if row.DisplayName else ""

        master_machine_title = display_name or machine_name or tag_no

        raw_json = _read_machine_json(sl_no)
        if not raw_json:
            offline_machines.append(
                {
                    "sl_no": sl_no,
                    "tagNo": tag_no,
                    "machineName": machine_name,
                    "displayName": display_name,
                    "deviceName": master_machine_title,
                }
            )
            continue

        values: dict[str, Any] = raw_json.get("values") or {}

        run_status = str(values.get("RunStatus", "STOPPED")).strip()
        machine_condition = str(values.get("MachineCondition", "Normal")).strip()
        extracted_at = raw_json.get("extracted_at")

        raw_alarms = values.get("ActiveAlarms")
        if not isinstance(raw_alarms, list):
            continue

        for item in raw_alarms:
            if not isinstance(item, dict):
                continue

            alarm_number = str(item.get("alarmNumber", "")).strip()
            message = str(item.get("message", "")).strip()
            raw_timestamp = str(item.get("timestamp", "")).strip()
            ist_timestamp = _format_utc_to_ist(raw_timestamp)

            alarm_rows.append(
                {
                    "sl_no": sl_no,
                    "tagNo": tag_no,
                    "machineName": machine_name,
                    "displayName": display_name,
                    "deviceName": master_machine_title,
                    "alarmNumber": alarm_number,
                    "message": message,
                    "runStatus": run_status,
                    "machineCondition": machine_condition,
                    "timestamp": ist_timestamp,
                    "rawUtcTimestamp": raw_timestamp,
                    "extractedAt": extracted_at,
                }
            )

    return {
        "alarms": alarm_rows,
        "totalAlarms": len(alarm_rows),
        "totalConfiguredMachines": len(rows),
        "offlineMachines": offline_machines,
    }