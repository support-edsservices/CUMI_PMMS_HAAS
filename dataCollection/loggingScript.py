import os
import re
import shutil
import time
import zipfile
from datetime import datetime, timezone, timedelta
import xml.etree.ElementTree as ET
import pyodbc

from config import (
    SERVER_NAME,
    DB_NAME,
    MACHINE_MASTER,
    DB_HISTORY,
    TABLE_PREFIX,
    HISTORY_DIR,
    CUMI_ALARM_DB,
    ALARM_TABLE_PREFIX,
)

ARCHIVE_DIR = "Archive"
LOGGER_INTERVAL_SECONDS = 10
IST_TZ = timezone(timedelta(hours=5, minutes=30))

# Exact XML dataItemId -> SQL Column Name for Machine History
TARGET_XML_FIELDS = {
    "rstat": "RunStatus",
    "mode": "ControllerMode",
    "ncprog": "Program",
    "sspeed": "SpindleSpeed",
    "rovrd": "RapidOverride",
    "fdovrd": "FeedrateOverride",
    "x_axis_load": "X_Axis_Load",
    "y_axis_load": "Y_Axis_Load",
    "z_axis_load": "Z_Axis_Load",
    "x_axis_actual_position": "X_Axis_Position",
    "y_axis_actual_position": "Y_Axis_Position",
    "z_axis_actual_position": "Z_Axis_Position",
    "machineruntime": "MachineRunTime",
    "lcycle": "LastCycle",
    "cyremtim": "CycleRemainingTime",
    "tcycle": "ThisCycle",
}


def get_odbc_driver() -> str:
    drivers = [d for d in pyodbc.drivers() if "SQL Server" in d]
    for preferred in [
        "ODBC Driver 18 for SQL Server",
        "ODBC Driver 17 for SQL Server",
        "SQL Server Native Client 11.0",
        "SQL Server",
    ]:
        if preferred in drivers:
            return preferred
    return drivers[-1] if drivers else "ODBC Driver 17 for SQL Server"


DRIVER_NAME = get_odbc_driver()


def get_connection(database: str, autocommit: bool = False) -> pyodbc.Connection:
    conn_str = (
        f"DRIVER={{{DRIVER_NAME}}};"
        f"SERVER={SERVER_NAME};"
        f"DATABASE={database};"
        f"Trusted_Connection=yes;"
        f"TrustServerCertificate=yes;"
    )
    return pyodbc.connect(conn_str, autocommit=autocommit)


def ensure_databases_exist() -> None:
    """Creates both CUMI_Machine_History and CUMI_ALARM_HISTORY databases if missing."""
    with get_connection("master", autocommit=True) as conn:
        cursor = conn.cursor()
        for db_name in (DB_HISTORY, CUMI_ALARM_DB):
            cursor.execute(
                f"""
                IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'{db_name}')
                BEGIN
                    CREATE DATABASE [{db_name}];
                END
                """
            )


def ensure_machine_history_table(cursor: pyodbc.Cursor, table_name: str) -> None:
    """Creates or upgrades S1N[TAG_NO] in CUMI_Machine_History."""
    cursor.execute(
        f"""
        IF OBJECT_ID(N'dbo.[{table_name}]', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.[{table_name}] (
                ID BIGINT IDENTITY(1,1) PRIMARY KEY,
                [timestamp] DATETIME2(3) NOT NULL UNIQUE,
                [timestamp_utc] VARCHAR(40) NULL,
                [RunStatus] VARCHAR(50) NULL,
                [ControllerMode] VARCHAR(50) NULL,
                [Program] VARCHAR(100) NULL,
                [SpindleSpeed] FLOAT NULL,
                [RapidOverride] FLOAT NULL,
                [FeedrateOverride] FLOAT NULL,
                [X_Axis_Load] FLOAT NULL,
                [Y_Axis_Load] FLOAT NULL,
                [Z_Axis_Load] FLOAT NULL,
                [X_Axis_Position] FLOAT NULL,
                [Y_Axis_Position] FLOAT NULL,
                [Z_Axis_Position] FLOAT NULL,
                [MachineRunTime] BIGINT NULL,
                [LastCycle] BIGINT NULL,
                [CycleRemainingTime] BIGINT NULL,
                [ThisCycle] BIGINT NULL,
                [LoggedAt] DATETIME2(3) DEFAULT SYSDATETIME()
            );
        END
        ELSE
        BEGIN
            IF COL_LENGTH(N'dbo.[{table_name}]', N'X_Axis_Position') IS NULL
                ALTER TABLE dbo.[{table_name}] ADD [X_Axis_Position] FLOAT NULL;
            IF COL_LENGTH(N'dbo.[{table_name}]', N'Y_Axis_Position') IS NULL
                ALTER TABLE dbo.[{table_name}] ADD [Y_Axis_Position] FLOAT NULL;
            IF COL_LENGTH(N'dbo.[{table_name}]', N'Z_Axis_Position') IS NULL
                ALTER TABLE dbo.[{table_name}] ADD [Z_Axis_Position] FLOAT NULL;
        END
        """
    )


def ensure_alarm_table(cursor: pyodbc.Cursor, table_name: str) -> None:
    """Creates S1N[TAG_NO] in CUMI_ALARM_HISTORY if missing."""
    cursor.execute(
        f"""
        IF OBJECT_ID(N'dbo.[{table_name}]', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.[{table_name}] (
                [id] BIGINT IDENTITY(1,1) PRIMARY KEY,
                [timestamp] DATETIME2(3) NOT NULL,
                [timestamp_utc] VARCHAR(40) NOT NULL,
                [alarmNumber] VARCHAR(30) NOT NULL,
                [alarmmessage] NVARCHAR(500) NULL,
                [isClosed] BIT NOT NULL DEFAULT 0,
                [closed_at_ist] DATETIME2(3) NULL,
                CONSTRAINT UQ_{table_name}_AlarmInstance UNIQUE ([alarmNumber], [timestamp_utc])
            );
        END
        """
    )


def get_master_machines() -> list[dict]:
    """Fetches SL_NO and TAG_NO mappings from CUMI_MACHINE_MASTER.dbo.MachineMaster."""
    machines = []
    with get_connection(DB_NAME) as conn:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT SL_NO, TAG_NO, MachineName FROM dbo.[{MACHINE_MASTER}] WHERE SL_NO IS NOT NULL AND TAG_NO IS NOT NULL"
        )
        for row in cursor.fetchall():
            machines.append(
                {
                    "SL_NO": str(row.SL_NO).strip(),
                    "TAG_NO": int(row.TAG_NO),
                    "MachineName": str(row.MachineName or "").strip(),
                }
            )
    return machines


def parse_filename_datetime(filename: str) -> tuple[datetime | None, str | None]:
    """Parses DD-MM-YYYYTHH-MM-SS.xml into (datetime_object, 'DD-MM-YYYY')."""
    stem = os.path.splitext(filename)[0]
    match = re.match(
        r"^(\d{2}-\d{2}-\d{4})[Tt](\d{2})[-:](\d{2})[-:](\d{2})(?:\.(\d+))?$",
        stem,
    )
    if not match:
        return None, None

    date_part, hh, mm, ss, frac = match.groups()
    microsecond = int(frac.ljust(6, "0")[:6]) if frac else 0

    try:
        dt_obj = datetime.strptime(f"{date_part} {hh}:{mm}:{ss}", "%d-%m-%Y %H:%M:%S").replace(
            microsecond=microsecond
        )
        return dt_obj, date_part
    except ValueError:
        return None, None


def strip_ns(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def utc_iso_to_ist_naive(utc_str: str) -> datetime:
    """Converts ISO-8601 UTC string (e.g. '2026-11-28T04:56:24.093Z') to IST datetime."""
    clean_str = utc_str.strip()
    if clean_str.endswith("Z"):
        clean_str = clean_str[:-1] + "+00:00"

    dt_utc = datetime.fromisoformat(clean_str)
    if dt_utc.tzinfo is None:
        dt_utc = dt_utc.replace(tzinfo=timezone.utc)

    return dt_utc.astimezone(IST_TZ).replace(tzinfo=None)


def safe_float(val: str | None) -> float | None:
    if val is None or val == "" or val.lower() == "unavailable":
        return None
    try:
        return float(val)
    except ValueError:
        return None


def safe_int(val: str | None) -> int | None:
    if val is None or val == "" or val.lower() == "unavailable":
        return None
    try:
        return int(float(val))
    except ValueError:
        return None


def parse_current_xml_all(file_path: str) -> tuple[dict, list[dict]]:
    """
    Single-pass XML parser:
    Returns (history_data_dict, active_alarms_list) from the same XML file.
    """
    tree = ET.parse(file_path)
    root = tree.getroot()

    history_data = {col: None for col in TARGET_XML_FIELDS.values()}
    history_data["timestamp_utc"] = None
    active_alarms = []

    for elem in root.iter():
        tag_name = strip_ns(elem.tag)

        # 1. Header UTC timestamp
        if tag_name == "Header" and not history_data["timestamp_utc"]:
            history_data["timestamp_utc"] = elem.attrib.get("creationTime")

        data_item_id = elem.attrib.get("dataItemId")

        # 2. Machine History fields
        if data_item_id in TARGET_XML_FIELDS:
            col_name = TARGET_XML_FIELDS[data_item_id]
            history_data[col_name] = (elem.text or "").strip()

        # 3. Active Alarms
        elif data_item_id == "aalarms":
            for sub in elem.iter():
                if strip_ns(sub.tag) == "Alarm":
                    alarm_num = str(sub.attrib.get("alarmNumber", "")).strip()
                    ts_utc = str(sub.attrib.get("timestamp", "")).strip()
                    msg = " ".join((sub.text or "").split())

                    if not alarm_num or not ts_utc:
                        continue

                    try:
                        ts_ist = utc_iso_to_ist_naive(ts_utc)
                    except ValueError:
                        ts_ist = datetime.now()

                    active_alarms.append(
                        {
                            "alarmNumber": alarm_num,
                            "timestamp_utc": ts_utc,
                            "timestamp_ist": ts_ist,
                            "alarmmessage": msg,
                        }
                    )

    float_cols = [
        "SpindleSpeed",
        "RapidOverride",
        "FeedrateOverride",
        "X_Axis_Load",
        "Y_Axis_Load",
        "Z_Axis_Load",
        "X_Axis_Position",
        "Y_Axis_Position",
        "Z_Axis_Position",
    ]
    int_cols = ["MachineRunTime", "LastCycle", "CycleRemainingTime", "ThisCycle"]

    for col in float_cols:
        history_data[col] = safe_float(history_data[col])
    for col in int_cols:
        history_data[col] = safe_int(history_data[col])

    return history_data, active_alarms


def insert_row_into_history(cursor: pyodbc.Cursor, table_name: str, file_dt: datetime, parsed: dict) -> None:
    """Inserts a single XML record into CUMI_Machine_History.dbo.S1N[TAG_NO]."""
    sql = f"""
    IF NOT EXISTS (SELECT 1 FROM dbo.[{table_name}] WHERE [timestamp] = ?)
    BEGIN
        INSERT INTO dbo.[{table_name}] (
            [timestamp], [timestamp_utc], [RunStatus], [ControllerMode], [Program],
            [SpindleSpeed], [RapidOverride], [FeedrateOverride],
            [X_Axis_Load], [Y_Axis_Load], [Z_Axis_Load],
            [X_Axis_Position], [Y_Axis_Position], [Z_Axis_Position],
            [MachineRunTime], [LastCycle], [CycleRemainingTime], [ThisCycle]
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    END
    """
    params = (
        file_dt,
        file_dt,
        parsed["timestamp_utc"],
        parsed["RunStatus"],
        parsed["ControllerMode"],
        parsed["Program"],
        parsed["SpindleSpeed"],
        parsed["RapidOverride"],
        parsed["FeedrateOverride"],
        parsed["X_Axis_Load"],
        parsed["Y_Axis_Load"],
        parsed["Z_Axis_Load"],
        parsed["X_Axis_Position"],
        parsed["Y_Axis_Position"],
        parsed["Z_Axis_Position"],
        parsed["MachineRunTime"],
        parsed["LastCycle"],
        parsed["CycleRemainingTime"],
        parsed["ThisCycle"],
    )
    cursor.execute(sql, params)


def sync_machine_alarms(
    cursor: pyodbc.Cursor,
    sl_no: str,
    table_name: str,
    current_alarms: list[dict],
    snapshot_dt: datetime,
) -> None:
    """
    Synchronizes alarms for one XML snapshot into CUMI_ALARM_HISTORY.dbo.S1N[TAG_NO]:
    - Opens new alarms (isClosed = 0) if (alarmNumber, timestamp_utc) is not yet recorded.
    - Closes previously open alarms (isClosed = 1) if they are no longer present in this XML.
    """
    cursor.execute(f"SELECT [id], [alarmNumber], [timestamp_utc] FROM dbo.[{table_name}] WHERE [isClosed] = 0")
    open_db_alarms = {
        (str(row.alarmNumber).strip(), str(row.timestamp_utc).strip()): row.id for row in cursor.fetchall()
    }

    current_keys = set()

    for alarm in current_alarms:
        key = (alarm["alarmNumber"], alarm["timestamp_utc"])
        current_keys.add(key)

        if key not in open_db_alarms:
            cursor.execute(
                f"SELECT 1 FROM dbo.[{table_name}] WHERE [alarmNumber] = ? AND [timestamp_utc] = ?",
                (alarm["alarmNumber"], alarm["timestamp_utc"]),
            )
            if not cursor.fetchone():
                cursor.execute(
                    f"""
                    INSERT INTO dbo.[{table_name}] (
                        [timestamp], [timestamp_utc], [alarmNumber], [alarmmessage], [isClosed]
                    )
                    VALUES (?, ?, ?, ?, 0);
                    """,
                    (
                        alarm["timestamp_ist"],
                        alarm["timestamp_utc"],
                        alarm["alarmNumber"],
                        alarm["alarmmessage"],
                    ),
                )
                print(
                    f"[ALARM OPENED] {sl_no} -> {table_name} | #{alarm['alarmNumber']} "
                    f"({alarm['alarmmessage']}) | IST: {alarm['timestamp_ist']}"
                )

    for key, row_id in open_db_alarms.items():
        if key not in current_keys:
            cursor.execute(
                f"""
                UPDATE dbo.[{table_name}]
                SET [isClosed] = 1, [closed_at_ist] = ?
                WHERE [id] = ?;
                """,
                (snapshot_dt, row_id),
            )
            print(f"[ALARM CLOSED] {sl_no} -> {table_name} | #{key[0]} (UTC: {key[1]}) marked isClosed = 1")


def move_file_to_date_folder(current_dir: str, filename: str, date_folder_name: str) -> None:
    """Moves a processed XML file into RecordHistory/<SL_NO>/Current/<DD-MM-YYYY>/."""
    date_dir = os.path.join(current_dir, date_folder_name)
    os.makedirs(date_dir, exist_ok=True)

    src_path = os.path.join(current_dir, filename)
    dst_path = os.path.join(date_dir, filename)
    shutil.move(src_path, dst_path)


def archive_and_zip_previous_days(sl_no: str, current_dir: str) -> None:
    """Zips any DD-MM-YYYY folder older than today into Archive/<SL_NO>/Current/<DD-MM-YYYY>.zip."""
    if not os.path.exists(current_dir):
        return

    today_date = datetime.now().date()

    for entry in os.listdir(current_dir):
        entry_path = os.path.join(current_dir, entry)
        if not os.path.isdir(entry_path) or not re.match(r"^\d{2}-\d{2}-\d{4}$", entry):
            continue

        try:
            folder_date = datetime.strptime(entry, "%d-%m-%Y").date()
        except ValueError:
            continue

        if folder_date < today_date:
            archive_target_parent = os.path.join(ARCHIVE_DIR, sl_no, "Current")
            os.makedirs(archive_target_parent, exist_ok=True)

            zip_path = os.path.join(archive_target_parent, f"{entry}.zip")
            temp_zip_path = os.path.join(archive_target_parent, f"{entry}.zip.tmp")

            try:
                existing_entries = set()
                if os.path.exists(zip_path):
                    with zipfile.ZipFile(zip_path, "r") as old_zf, zipfile.ZipFile(
                        temp_zip_path, "w", compression=zipfile.ZIP_DEFLATED
                    ) as new_zf:
                        for item in old_zf.infolist():
                            new_zf.writestr(item, old_zf.read(item.filename))
                            existing_entries.add(item.filename)

                        for root_dir, _, files in os.walk(entry_path):
                            for fname in files:
                                full_file = os.path.join(root_dir, fname)
                                arcname = os.path.join(entry, os.path.relpath(full_file, entry_path))
                                if arcname not in existing_entries:
                                    new_zf.write(full_file, arcname=arcname)
                else:
                    with zipfile.ZipFile(
                        temp_zip_path, "w", compression=zipfile.ZIP_DEFLATED
                    ) as new_zf:
                        for root_dir, _, files in os.walk(entry_path):
                            for fname in files:
                                full_file = os.path.join(root_dir, fname)
                                arcname = os.path.join(entry, os.path.relpath(full_file, entry_path))
                                new_zf.write(full_file, arcname=arcname)

                os.replace(temp_zip_path, zip_path)
                shutil.rmtree(entry_path)
                print(f"[ARCHIVED & ZIPPED] {entry_path} -> {zip_path}")

            except Exception as e:
                if os.path.exists(temp_zip_path):
                    os.remove(temp_zip_path)
                print(f"[ERROR] Failed zipping {entry_path}: {e}")


def process_logging_cycle() -> None:
    ensure_databases_exist()
    machines = get_master_machines()

    if not machines:
        print("[INFO] No machines found in MachineMaster table.")
        return

    with get_connection(DB_HISTORY) as hist_conn, get_connection(CUMI_ALARM_DB) as alarm_conn:
        hist_cursor = hist_conn.cursor()
        alarm_cursor = alarm_conn.cursor()

        for machine in machines:
            sl_no = machine["SL_NO"]
            tag_no = machine["TAG_NO"]
            hist_table_name = f"{TABLE_PREFIX}{tag_no}"
            alarm_table_name = f"{ALARM_TABLE_PREFIX}{tag_no}"

            current_dir = os.path.join(HISTORY_DIR, sl_no, "Current")
            if not os.path.exists(current_dir):
                continue

            ensure_machine_history_table(hist_cursor, hist_table_name)
            hist_conn.commit()

            ensure_alarm_table(alarm_cursor, alarm_table_name)
            alarm_conn.commit()

            # Collect all top-level XML files in Current/ and sort in ASCENDING timestamp order
            pending_files = []
            for fname in os.listdir(current_dir):
                full_path = os.path.join(current_dir, fname)
                if not os.path.isfile(full_path) or not fname.lower().endswith(".xml"):
                    continue

                dt_obj, date_folder = parse_filename_datetime(fname)
                if dt_obj and date_folder:
                    pending_files.append((dt_obj, date_folder, fname, full_path))

            pending_files.sort(key=lambda item: item[0])

            for file_dt, date_folder, fname, full_path in pending_files:
                try:
                    # Single-shot XML read for both Machine History and Alarms
                    parsed_history, parsed_alarms = parse_current_xml_all(full_path)

                    # 1. Insert Machine History row
                    insert_row_into_history(hist_cursor, hist_table_name, file_dt, parsed_history)
                    hist_conn.commit()

                    # 2. Sync Alarm History (open new alarms / close resolved alarms using file_dt)
                    sync_machine_alarms(alarm_cursor, sl_no, alarm_table_name, parsed_alarms, file_dt)
                    alarm_conn.commit()

                    # 3. Move XML file into DD-MM-YYYY folder only after both DB writes succeed
                    move_file_to_date_folder(current_dir, fname, date_folder)
                    print(f"[LOGGED] {sl_no} -> {hist_table_name} & {alarm_table_name} | {fname} -> {date_folder}/")

                except ET.ParseError as e:
                    print(f"[ERROR] Corrupt XML skipped ({full_path}): {e}")
                except Exception as e:
                    hist_conn.rollback()
                    alarm_conn.rollback()
                    print(f"[ERROR] Failed logging {full_path}: {e}")

            # Zip and archive any date folder older than today
            archive_and_zip_previous_days(sl_no, current_dir)


def main() -> None:
    print(f"Starting Unified SQL History & Alarm Logger on {SERVER_NAME}...")
    print(f"Master DB: {DB_NAME} | History DB: {DB_HISTORY} | Alarm DB: {CUMI_ALARM_DB}\n")

    try:
        while True:
            cycle_start = time.time()
            process_logging_cycle()

            elapsed = time.time() - cycle_start
            time.sleep(max(0, LOGGER_INTERVAL_SECONDS - elapsed))
    except KeyboardInterrupt:
        print("\nUnified Logger stopped by user.")


if __name__ == "__main__":
    main()