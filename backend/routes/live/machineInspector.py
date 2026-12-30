# backend/routes/live/machineInspector.py

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from config.db_config import db_cursor
from config.settings import DB_MASTER, MACHINE_MASTER_TABLE
from utils.day_hours import RunningHours, get_running_hours, optimizer_table_name
from utils.live_data import read_live_data
from utils.run_status import derive_run_status
from utils.security import get_current_user

router = APIRouter(
    prefix="/api/live/machine-inspector",
    tags=["Individual Machine Inspector"],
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


def _parse_alarms(raw_alarms: Any) -> list[dict[str, str]]:
    """Normalizes ActiveAlarms from MTConnect JSON into frontend alarm objects."""
    if not isinstance(raw_alarms, list):
        return []

    parsed: list[dict[str, str]] = []
    for item in raw_alarms:
        if not isinstance(item, dict):
            continue
        alarm_num = str(item.get("alarmNumber", "")).strip()
        message = str(item.get("message", "")).strip()
        timestamp = str(item.get("timestamp", "")).strip()

        msg_upper = message.upper()
        if any(k in msg_upper for k in ("EMERGENCY", "SERVO", "FAULT", "OVERLOAD", "CRASH")):
            severity = "CRITICAL"
        elif any(k in msg_upper for k in ("LOW", "WARN", "PRESSURE", "COOLANT", "TEMP")):
            severity = "WARNING"
        else:
            severity = "INFO"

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


def _build_inspector_payload(db_row: Any, hours: RunningHours) -> dict[str, Any]:
    # Strictly take machine identity from dbo.MachineMaster
    sl_no = int(db_row.SL_NO)
    tag_no = str(db_row.TAG_NO).strip() if db_row.TAG_NO else f"M-{sl_no}"
    order_no = int(db_row.order_no) if db_row.order_no is not None else 0
    machine_name = str(db_row.MachineName).strip() if db_row.MachineName else ""
    display_name = str(db_row.DisplayName).strip() if db_row.DisplayName else ""
    ip_address = str(db_row.ip_address).strip() if db_row.ip_address else ""
    port_no = int(db_row.PORT_NO) if db_row.PORT_NO is not None else 0

    # Primary label strictly from Master Table columns
    master_label = display_name or machine_name or tag_no

    optimizer_table = optimizer_table_name(db_row.TAG_NO)
    running_hours = {
        "runHoursToday": hours.today.get(optimizer_table),
        "elapsedHoursToday": hours.elapsed_today,
        "runHoursMonth": hours.month.get(optimizer_table),
        "elapsedHoursMonth": hours.elapsed_month,
    }

    raw_json, offline_reason = read_live_data(sl_no)
    values: dict[str, Any] = raw_json.get("values") or {}
    alarms = _parse_alarms(values.get("ActiveAlarms"))

    if offline_reason:
        return {
            "sl_no": sl_no,
            "id": tag_no,
            "order_no": order_no,
            "machineName": machine_name,
            "displayName": display_name,
            "deviceName": master_label,
            "ip_address": ip_address,
            "port_no": port_no,
            "offlineReason": offline_reason,
            "extractedAt": raw_json.get("extracted_at"),
            "status": "Offline",
            "runStatus": "OFFLINE",
            "availability": "UNAVAILABLE",
            "controllerMode": "N/A",
            "program": "N/A",
            "spindleSpeed": 0.0,
            "maxSpindleSpeed": 12000,
            "spindleLoad": 0.0,
            "rapidOverride": 0,
            "feedrateOverride": 0,
            "xAxisLoad": 0.0,
            "yAxisLoad": 0.0,
            "zAxisLoad": 0.0,
            "xPosition": 0.0,
            "yPosition": 0.0,
            "zPosition": 0.0,
            **running_hours,
            "thisCycleSec": 0,
            "lastCycleSec": 0,
            "cycleRemainingSec": 0,
            "m30Counter": 0,
            "emergencyStop": "UNKNOWN",
            "machineCondition": "Offline",
            "todayTotalAlarms": len(alarms),
            "alarms": alarms,  # Last known alarms
        }

    run_status = str(values.get("RunStatus", "STOPPED"))
    status_label = derive_run_status(run_status)

    max_spindle = _safe_int(
        values.get("MaxPurchSpindleSpeed") or values.get("MainSpMaxOpenLoopSpeed"),
        12000,
    )

    return {
        "sl_no": sl_no,
        "id": tag_no,
        "order_no": order_no,
        "machineName": machine_name,
        "displayName": display_name,
        "deviceName": master_label,
        "ip_address": ip_address,
        "port_no": port_no,
        "offlineReason": None,
        "extractedAt": raw_json.get("extracted_at"),
        "status": status_label,
        "runStatus": run_status,
        "availability": str(values.get("Availability", "UNAVAILABLE")),
        "controllerMode": str(values.get("Mode", "N/A")),
        "program": str(values.get("Program", "N/A")),
        "spindleSpeed": round(_safe_float(values.get("SpindleSpeed"), 0.0), 1),
        "maxSpindleSpeed": max_spindle if max_spindle > 0 else 12000,
        "spindleLoad": round(_safe_float(values.get("SpindleLoad"), 0.0), 1),
        "rapidOverride": _safe_int(values.get("RapidOverride"), 0),
        "feedrateOverride": _safe_int(values.get("FeedrateOverride"), 0),
        "xAxisLoad": round(_safe_float(values.get("X_Axis_Load"), 0.0), 1),
        "yAxisLoad": round(_safe_float(values.get("Y_Axis_Load"), 0.0), 1),
        "zAxisLoad": round(_safe_float(values.get("Z_Axis_Load"), 0.0), 1),
        "xPosition": round(_safe_float(values.get("X_Axis_Actual_Position"), 0.0), 4),
        "yPosition": round(_safe_float(values.get("Y_Axis_Actual_Position"), 0.0), 4),
        "zPosition": round(_safe_float(values.get("Z_Axis_Actual_Position"), 0.0), 4),
        **running_hours,
        "thisCycleSec": _safe_int(values.get("ThisCycle"), 0),
        "lastCycleSec": _safe_int(values.get("LastCycle"), 0),
        "cycleRemainingSec": _safe_int(values.get("CycleRemainingTime"), 0),
        "m30Counter": _safe_int(values.get("M30Counter1"), 0),
        "emergencyStop": str(values.get("EmergencyStop", "ARMED")),
        "machineCondition": str(values.get("MachineCondition", "Normal")),
        "todayTotalAlarms": len(alarms),
        "alarms": alarms,
    }


@router.get("/machines")
def get_inspector_machine_list(
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Returns all machines configured in dbo.MachineMaster."""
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

    hours = get_running_hours()
    machines = [_build_inspector_payload(r, hours) for r in rows]
    return {
        "machines": machines,
        "total": len(machines),
    }


@router.get("/{sl_no}")
def get_inspector_machine_detail(
    sl_no: int,
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Returns live telemetry for a single machine configured in dbo.MachineMaster."""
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

    return {"machine": _build_inspector_payload(row, get_running_hours())}