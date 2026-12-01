# backend/routes/live/liveDashboard.py
# ORIGINAL LOGIC + DEBUG PRINTS (set DEBUG = False to silence)

import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from config.db_config import db_cursor
from config.settings import DB_MASTER, MACHINE_MASTER_TABLE, ONLINE_JSON_PATH
from utils.security import get_current_user

DEBUG = True


def dbg(*args: Any) -> None:
    if DEBUG:
        # print("[DASH-DEBUG]", *args, flush=True)
        pass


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
        dbg(f"  status rule hit: availability={avail_upper!r} != AVAILABLE -> Stopped")
        return "Stopped"
    if estop_upper == "TRIGGERED":
        dbg("  status rule hit: EmergencyStop TRIGGERED -> Stopped")
        return "Stopped"
    if cond_upper == "FAULT":
        dbg("  status rule hit: MachineCondition FAULT -> Stopped")
        return "Stopped"
    if run_upper in ("STOPPED", "INTERRUPTED", "PROGRAM_STOPPED"):
        dbg(f"  status rule hit: RunStatus {run_upper!r} -> Stopped")
        return "Stopped"
    if run_upper in ("ACTIVE", "EXECUTING", "RUNNING"):
        dbg(f"  status rule hit: RunStatus {run_upper!r} -> Running")
        return "Running"
    if run_upper in ("READY", "IDLE", "FEED_HOLD", "OPTIONAL_STOP"):
        dbg(f"  status rule hit: RunStatus {run_upper!r} -> Idle")
        return "Idle"
    dbg(f"  status rule hit: no match for RunStatus {run_upper!r} -> Idle (default)")
    return "Idle"


def _parse_alarms(raw_alarms: Any) -> list[dict[str, str]]:
    """Normalizes ActiveAlarms from the MTConnect JSON into frontend alarm objects."""
    if not isinstance(raw_alarms, list):
        dbg(f"  ActiveAlarms is {type(raw_alarms).__name__}, not list -> no alarms")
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
    dbg(f"  parsed {len(parsed)} alarm(s)")
    return parsed


def _read_machine_json(sl_no: int) -> dict[str, Any] | None:
    """Reads <ONLINE_JSON_PATH>/<sl_no>.json safely."""
    json_file: Path = Path(ONLINE_JSON_PATH) / f"{sl_no}.json"
    dbg(f"Looking for file: {json_file}")
    dbg(f"  exists={json_file.exists()} is_file={json_file.is_file()}")
    if not json_file.exists() or not json_file.is_file():
        dbg("  -> FILE NOT FOUND")
        return None
    try:
        with json_file.open("r", encoding="utf-8") as f:
            data = json.load(f)
        dbg(f"  -> read OK, top-level keys: {list(data.keys())}")
        return data
    except Exception as exc:
        # print(f"[LIVE JSON READ ERROR] Failed reading {json_file}: {exc}")
        dbg(f"  -> READ/PARSE ERROR: {exc}")
        return None


def _build_machine_payload(db_row: Any) -> dict[str, Any]:
    sl_no = int(db_row.SL_NO)
    tag_no = str(db_row.TAG_NO).strip() if db_row.TAG_NO else f"M-{sl_no}"
    order_no = int(db_row.order_no) if db_row.order_no is not None else 0
    machine_name = str(db_row.MachineName).strip() if db_row.MachineName else ""
    display_name = str(db_row.DisplayName).strip() if db_row.DisplayName else tag_no
    ip_address = str(db_row.ip_address).strip() if db_row.ip_address else ""
    port_no = int(db_row.PORT_NO) if db_row.PORT_NO is not None else 0

    dbg("-" * 60)
    dbg(
        f"DB row: SL_NO={db_row.SL_NO!r} TAG_NO={db_row.TAG_NO!r} "
        f"MachineName={db_row.MachineName!r} DisplayName={db_row.DisplayName!r}"
    )

    raw_json = _read_machine_json(sl_no)

    if not raw_json:
        dbg("Returning OFFLINE default payload (jsonFound=False)")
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
    # print("-----------------------------------------",values)
    device_info: dict[str, Any] = raw_json.get("device") or {}

    availability = str(values.get("Availability", "UNAVAILABLE"))
    run_status = str(values.get("RunStatus", "STOPPED"))
    condition = str(values.get("MachineCondition", "Normal"))
    estop = str(values.get("EmergencyStop", "ARMED"))

    dbg(f"extracted_at in file = {raw_json.get('extracted_at')!r}")
    dbg(
        f"Raw inputs: Availability={availability!r} RunStatus={run_status!r} "
        f"MachineCondition={condition!r} EmergencyStop={estop!r}"
    )

    status_label = _derive_dashboard_status(availability, run_status, condition, estop)

    run_time_sec = _safe_float(values.get("MachineRunTime"), 0.0)
    spindle_time_sec = _safe_float(values.get("SpindleTime"), 0.0)

    dbg(
        f"Raw: SpindleSpeed={values.get('SpindleSpeed')!r} "
        f"SpindleLoad={values.get('SpindleLoad')!r} "
        f"MachineRunTime={values.get('MachineRunTime')!r} "
        f"SpindleTime={values.get('SpindleTime')!r} "
        f"M30Counter1={values.get('M30Counter1')!r}"
    )

    payload = {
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
    dbg(
        f"FINAL: status={payload['status']} spindleSpeed={payload['spindleSpeed']} "
        f"runHrs={payload['machineRunTimeHrs']} spindleHrs={payload['accumulatedTimeHrs']} "
        f"alarms={len(payload['alarms'])}"
    )
    return payload


@router.get("")
def get_all_live_machines(
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Fetches all machines from dbo.MachineMaster and loads each machine's
    live telemetry from <ONLINE_JSON_PATH>/<SL_NO>.json.
    """
    dbg("=" * 60)
    dbg(f"GET /api/live/dashboard  | ONLINE_JSON_PATH={ONLINE_JSON_PATH}")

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

    dbg(f"MachineMaster rows fetched: {len(rows)}")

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
    dbg(f"GET /api/live/dashboard/{sl_no}")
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