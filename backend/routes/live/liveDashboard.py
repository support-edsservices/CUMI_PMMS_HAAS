# backend/routes/live/liveDashboard.py

import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from config.db_config import db_cursor
from config.settings import DB_MASTER, MACHINE_MASTER_TABLE, ONLINE_JSON_PATH
from utils.security import get_current_user

router = APIRouter(
    prefix="/api/live/dashboard",
    tags=["Live Machine Dashboard"],
)


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        if val is None or str(val).strip().lower() in ("", "null", "unavailable"):
            return default
        return float(val)
    except (ValueError, TypeError):
        return default


def _safe_int(val: Any, default: int = 0) -> int:
    try:
        if val is None or str(val).strip().lower() in ("", "null", "unavailable"):
            return default
        return int(float(val))
    except (ValueError, TypeError):
        return default


def _derive_dashboard_status(
    availability: str, run_status: str, condition: str, estop: str
) -> str:
    """Maps raw MTConnect states into Running, Idle, Stopped, or Maintenance."""
    avail_upper = availability.strip().upper()
    run_upper = run_status.strip().upper()
    cond_upper = condition.strip().upper()
    estop_upper = estop.strip().upper()

    if avail_upper != "AVAILABLE":
        return "Stopped"
    if estop_upper == "TRIGGERED" or cond_upper == "FAULT" or run_upper in (
        "STOPPED",
        "INTERRUPTED",
        "PROGRAM_STOPPED",
    ):
        return "Stopped"
    if run_upper in ("ACTIVE", "EXECUTING", "RUNNING"):
        return "Running"
    if run_upper in ("READY", "IDLE", "FEED_HOLD", "OPTIONAL_STOP"):
        return "Idle"
    return "Idle"


def _parse_alarms(raw_alarms: Any) -> list[dict[str, str]]:
    """Normalizes ActiveAlarms from the MTConnect JSON into frontend alarm objects."""
    if not isinstance(raw_alarms, list):
        return []

    parsed: list[dict[str, str]] = []
    for item in raw_alarms:
        if not isinstance(item, dict):
            continue
        alarm_num = str(item.get("alarmNumber", "")).strip()
        message = str(item.get("message", "")).strip()
        timestamp = str(item.get("timestamp", "")).strip()

        # Infer severity from message keywords
        msg_upper = message.upper()
        if any(k in msg_upper for k in ("EMERGENCY", "SERVO", "FAULT", "OVERLOAD", "CRASH")):
            severity = "CRITICAL"
        elif any(k in msg_upper for k in ("LOW", "WARN", "PRESSURE", "COOLANT", "TEMP")):
            severity = "WARNING"
        else:
            severity = "INFO"

        # Extract short HH:MM from ISO timestamp (e.g. "2026-11-28T04:56:24.093Z" -> "04:56")
        time_short = timestamp[11:16] if len(timestamp) >= 16 else ""

        parsed.append(
            {
                "alarmNumber": alarm_num,
                "severity": severity,
                "title": message,
                "description": message,
                "timestamp": timestamp,
                "timeShort": time_short,
            }
        )
    return parsed


def _read_machine_json(sl_no: int) -> dict[str, Any] | None:
    """Reads <ONLINE_JSON_PATH>/<sl_no>.json safely."""
    json_file: Path = Path(ONLINE_JSON_PATH) / f"{sl_no}.json"
    if not json_file.exists() or not json_file.is_file():
        return None
    try:
        with json_file.open("r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as exc:
        print(f"[LIVE JSON READ ERROR] Failed reading {json_file}: {exc}")
        return None


def _build_machine_payload(db_row: Any) -> dict[str, Any]:
    sl_no = int(db_row.SL_NO)
    tag_no = str(db_row.TAG_NO).strip() if db_row.TAG_NO else f"M-{sl_no}"
    order_no = int(db_row.order_no) if db_row.order_no is not None else 0
    machine_name = str(db_row.MachineName).strip() if db_row.MachineName else ""
    display_name = str(db_row.DisplayName).strip() if db_row.DisplayName else tag_no
    ip_address = str(db_row.ip_address).strip() if db_row.ip_address else ""
    port_no = int(db_row.PORT_NO) if db_row.PORT_NO is not None else 0

    raw_json = _read_machine_json(sl_no)

    if not raw_json:
        return {
            "sl_no": sl_no,
            "id": tag_no,
            "order_no": order_no,
            "deviceName": machine_name,
            "displayName": display_name,
            "ip_address": ip_address,
            "port_no": port_no,
            "jsonFound": False,
            "extractedAt": None,
            "status": "Stopped",
            "availability": "UNAVAILABLE",
            "controllerMode": "N/A",
            "program": "N/A",
            "spindleSpeed": 0.0,
            "spindleLoad": 0.0,
            "rapidOverride": 0,
            "feedrateOverride": 0,
            "xAxisLoad": 0.0,
            "yAxisLoad": 0.0,
            "zAxisLoad": 0.0,
            "xAxisPos": 0.0,
            "yAxisPos": 0.0,
            "zAxisPos": 0.0,
            "machineRunTimeHrs": 0.0,
            "accumulatedTimeHrs": 0.0,
            "m30Counter": 0,
            "emergencyStop": "UNKNOWN",
            "machineCondition": "Offline",
            "alarms": [],
        }

    values: dict[str, Any] = raw_json.get("values") or {}
    device_info: dict[str, Any] = raw_json.get("device") or {}

    availability = str(values.get("Availability", "UNAVAILABLE"))
    run_status = str(values.get("RunStatus", "STOPPED"))
    condition = str(values.get("MachineCondition", "Normal"))
    estop = str(values.get("EmergencyStop", "ARMED"))

    status_label = _derive_dashboard_status(availability, run_status, condition, estop)

    # MachineRunTime and LastCycle/ThisCycle in MTConnect NGC are in seconds -> convert to hours
    run_time_sec = _safe_float(values.get("MachineRunTime"), 0.0)
    spindle_time_sec = _safe_float(values.get("SpindleTime"), 0.0)

    return {
        "sl_no": sl_no,
        "id": tag_no,
        "order_no": order_no,
        "deviceName": str(device_info.get("name") or machine_name),
        "displayName": display_name,
        "ip_address": ip_address,
        "port_no": port_no,
        "jsonFound": True,
        "extractedAt": raw_json.get("extracted_at"),
        "status": status_label,
        "availability": availability,
        "runStatus": run_status,
        "controllerMode": str(values.get("Mode", "N/A")),
        "program": str(values.get("Program", "N/A")),
        "spindleSpeed": round(_safe_float(values.get("SpindleSpeed"), 0.0), 1),
        "spindleLoad": round(_safe_float(values.get("SpindleLoad"), 0.0), 1),
        "rapidOverride": _safe_int(values.get("RapidOverride"), 0),
        "feedrateOverride": _safe_int(values.get("FeedrateOverride"), 0),
        "xAxisLoad": round(_safe_float(values.get("X_Axis_Load"), 0.0), 1),
        "yAxisLoad": round(_safe_float(values.get("Y_Axis_Load"), 0.0), 1),
        "zAxisLoad": round(_safe_float(values.get("Z_Axis_Load"), 0.0), 1),
        "xAxisPos": round(_safe_float(values.get("X_Axis_Actual_Position"), 0.0), 4),
        "yAxisPos": round(_safe_float(values.get("Y_Axis_Actual_Position"), 0.0), 4),
        "zAxisPos": round(_safe_float(values.get("Z_Axis_Actual_Position"), 0.0), 4),
        "machineRunTimeHrs": round(run_time_sec / 3600.0, 2),
        "accumulatedTimeHrs": round(spindle_time_sec / 3600.0, 2),
        "m30Counter": _safe_int(values.get("M30Counter1"), 0),
        "emergencyStop": estop,
        "machineCondition": condition,
        "alarms": _parse_alarms(values.get("ActiveAlarms")),
    }


@router.get("")
def get_all_live_machines(
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Fetches all machines from dbo.MachineMaster and loads each machine's
    live telemetry from <ONLINE_JSON_PATH>/<SL_NO>.json.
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

    machines = [_build_machine_payload(r) for r in rows]

    return {
        "machines": machines,
        "total": len(machines),
        "json_directory": str(ONLINE_JSON_PATH),
    }


@router.get("/{sl_no}")
def get_single_live_machine(
    sl_no: int,
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Fetches live telemetry for a single machine by SL_NO."""
    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"""
            SELECT [SL_NO], [TAG_NO], [order_no], [MachineName],
                   [DisplayName], [ip_address], [PORT_NO]
            FROM dbo.[{MACHINE_MASTER_TABLE}]
            WHERE [SL_NO] = ?;
            """,
            (sl_no,),
        )
        row = cursor.fetchone()

    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Machine with SL_NO {sl_no} not found in MachineMaster.",
        )

    return {"machine": _build_machine_payload(row)}