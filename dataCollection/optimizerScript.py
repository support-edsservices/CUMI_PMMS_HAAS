# /dataCollection/optimizerScript.py
"""
Shift-wise optimizer (runs as its own process, next to loggingScript.py).

Every INTERVAL_MINUTES, for today and the last BACKFILL_DAYS days, it stores the
first and last MachineRunTime reading of every shift, for every machine:

    CUMI_Machine_History.dbo.S1N[TAG_NO]  ->  CUMI_OPTIMIZER.dbo.S1N[TAG_NO]

Shift timings come from CUMI_MACHINE_MASTER.dbo.ShiftDetails.
Example, Day Overall 06:00 -> 06:00 next day, saved under the date it started:
    StartReading = first reading at or after 06:00
    EndReading   = last reading at or before 06:00 the next day

A row that already exists for the same date + ReadingType is overwritten.
A finished shift without any reading gets a row with NULL readings ("no data"),
starting from the machine's first day of history. It is filled if readings arrive later.
"""

from contextlib import closing
from datetime import date, datetime, timedelta
import time

import pyodbc

from config import (
    BACKFILL_DAYS,
    DB_HISTORY,
    DB_NAME,
    INTERVAL_MINUTES,
    OPTIMIZER_DB,
    OPTIMZER_TABLE_PREFIX,
    READING_TYPE,
    SHIFT_TABLE,
    TABLE_PREFIX,
)
from loggingScript import get_connection, get_master_machines

# History column used as the meter. It must be a running counter (seconds).
READING_COLUMN = "MachineRunTime"

OPTIMIZER_COLUMNS = {
    "timestamp": "DATE",
    "StartReading": "BIGINT",
    "EndReading": "BIGINT",
    "ReadingType": "INT",
}


# ---------------------------------------------------------------------------
# Database / table / column creation
# ---------------------------------------------------------------------------
def ensure_optimizer_database() -> None:
    with closing(get_connection("master", autocommit=True)) as conn:
        conn.cursor().execute(
            f"IF DB_ID(N'{OPTIMIZER_DB}') IS NULL CREATE DATABASE [{OPTIMIZER_DB}];"
        )


def ensure_optimizer_table(cursor: pyodbc.Cursor, table_name: str) -> None:
    """Creates S1N[TAG_NO] if missing, then adds any column that is missing."""
    cursor.execute(
        f"""
        IF OBJECT_ID(N'dbo.[{table_name}]', N'U') IS NULL
            CREATE TABLE dbo.[{table_name}] (
                [ID] BIGINT IDENTITY(1,1) PRIMARY KEY,
                [timestamp] DATE NOT NULL,
                [StartReading] BIGINT NULL,
                [EndReading] BIGINT NULL,
                [ReadingType] INT NOT NULL,
                CONSTRAINT [UQ_{table_name}_DateReadingType] UNIQUE ([timestamp], [ReadingType])
            );
        """
    )
    for column, sql_type in OPTIMIZER_COLUMNS.items():
        cursor.execute(
            f"""
            IF COL_LENGTH(N'dbo.[{table_name}]', N'{column}') IS NULL
                ALTER TABLE dbo.[{table_name}] ADD [{column}] {sql_type} NULL;
            """
        )


# ---------------------------------------------------------------------------
# Shift timings
# ---------------------------------------------------------------------------
def parse_shift(row: pyodbc.Row) -> dict:
    """Turns one ShiftDetails row into offsets from midnight. Raises ValueError if unusable."""
    reading_types = {name.lower(): number for number, name in READING_TYPE.items()}
    name = (row.Shiftname or "").strip()
    reading_type = reading_types.get(name.lower())
    if reading_type is None:
        raise ValueError(f"name must be one of {list(READING_TYPE.values())}")

    start_h, start_m = row.shiftStartTimeHours, row.shiftStartTimeMinutes
    end_h, end_m = row.shiftEndTimeHours, row.shiftEndTimeMinutes
    if None in (start_h, start_m, end_h, end_m):
        raise ValueError("start or end time is empty")
    if not (0 <= start_h <= 23 and 0 <= end_h <= 23 and 0 <= start_m <= 59 and 0 <= end_m <= 59):
        raise ValueError("start or end time is not a valid 24-hour time")

    start = timedelta(hours=start_h, minutes=start_m)
    end = timedelta(hours=end_h, minutes=end_m)
    ends_next_day = end <= start

    # The times alone decide the end day, so a saved flag that disagrees is a wrong entry.
    flag = (row.IsTodayNextDay or "").lower().replace(" ", "").replace("_", "")
    if flag and flag != ("nextday" if ends_next_day else "today"):
        raise ValueError(f"IsTodayNextDay = '{row.IsTodayNextDay}' does not match the start and end time")

    if ends_next_day:
        end += timedelta(days=1)
    return {"name": name, "reading_type": reading_type, "start": start, "end": end}


def load_shifts() -> list[dict]:
    with closing(get_connection(DB_NAME)) as conn:
        rows = conn.cursor().execute(
            f"""
            SELECT [ID], [Shiftname], [IsTodayNextDay],
                   [shiftStartTimeHours], [shiftStartTimeMinutes],
                   [shiftEndTimeHours], [shiftEndTimeMinutes]
            FROM dbo.[{SHIFT_TABLE}]
            ORDER BY [ID];
            """
        ).fetchall()

    shifts: dict[int, dict] = {}
    for row in rows:
        try:
            shift = parse_shift(row)
            if shift["reading_type"] in shifts:
                raise ValueError("this shift is entered more than once, using the first entry")
            shifts[shift["reading_type"]] = shift
        except ValueError as e:
            print(f"[SHIFT SKIPPED] {SHIFT_TABLE} ID {row.ID} ('{row.Shiftname}'): {e}")
    return [shifts[reading_type] for reading_type in sorted(shifts)]


# ---------------------------------------------------------------------------
# Readings
# ---------------------------------------------------------------------------
def fetch_start_end_reading(
    cursor: pyodbc.Cursor, table_name: str, start_dt: datetime, end_dt: datetime
) -> tuple[int | None, int | None]:
    """First and last reading inside the shift. Rows with an empty reading are ignored."""
    query = f"""
        SELECT TOP 1 [{READING_COLUMN}] FROM dbo.[{table_name}]
        WHERE [timestamp] >= ? AND [timestamp] <= ? AND [{READING_COLUMN}] IS NOT NULL
        ORDER BY [timestamp]
    """
    row = cursor.execute(
        f"SELECT ({query} ASC), ({query} DESC);", (start_dt, end_dt, start_dt, end_dt)
    ).fetchone()
    return row[0], row[1]


def fetch_first_history_time(cursor: pyodbc.Cursor, table_name: str) -> datetime | None:
    return cursor.execute(
        f"SELECT MIN([timestamp]) FROM dbo.[{table_name}] WHERE [{READING_COLUMN}] IS NOT NULL;"
    ).fetchval()


def save_reading(
    cursor: pyodbc.Cursor, table_name: str, day: date, reading_type: int, start_reading: int, end_reading: int
) -> None:
    """Overwrites the row for this date + ReadingType, or inserts it the first time."""
    cursor.execute(
        f"""
        UPDATE dbo.[{table_name}] SET [StartReading] = ?, [EndReading] = ?
        WHERE [timestamp] = ? AND [ReadingType] = ?;

        IF @@ROWCOUNT = 0
            INSERT INTO dbo.[{table_name}] ([timestamp], [StartReading], [EndReading], [ReadingType])
            VALUES (?, ?, ?, ?);
        """,
        (start_reading, end_reading, day, reading_type, day, start_reading, end_reading, reading_type),
    )


def save_empty_reading(cursor: pyodbc.Cursor, table_name: str, day: date, reading_type: int) -> int:
    """Adds a NULL row for a shift without data. Never touches a row that already exists."""
    return cursor.execute(
        f"""
        INSERT INTO dbo.[{table_name}] ([timestamp], [StartReading], [EndReading], [ReadingType])
        SELECT ?, NULL, NULL, ?
        WHERE NOT EXISTS (
            SELECT 1 FROM dbo.[{table_name}] WHERE [timestamp] = ? AND [ReadingType] = ?
        );
        """,
        (day, reading_type, day, reading_type),
    ).rowcount


def optimize_machine(
    hist_cursor: pyodbc.Cursor, opt_cursor: pyodbc.Cursor, machine: dict, shifts: list[dict], now: datetime
) -> None:
    history_table = f"{TABLE_PREFIX}{machine['TAG_NO']}"
    optimizer_table = f"{OPTIMZER_TABLE_PREFIX}{machine['TAG_NO']}"

    ensure_optimizer_table(opt_cursor, optimizer_table)

    if hist_cursor.execute("SELECT OBJECT_ID(?, N'U');", (f"dbo.[{history_table}]",)).fetchval() is None:
        print(f"[NO HISTORY] {machine['SL_NO']}: {DB_HISTORY}.dbo.{history_table} does not exist yet")
        return

    first_history = fetch_first_history_time(hist_cursor, history_table)
    last_shift_end = max(shift["end"] for shift in shifts)

    saved = empty = 0
    for days_back in range(BACKFILL_DAYS, -1, -1):
        day = now.date() - timedelta(days=days_back)
        midnight = datetime(day.year, day.month, day.day)
        has_history = first_history is not None and midnight + last_shift_end >= first_history

        for shift in shifts:
            start_dt, end_dt = midnight + shift["start"], midnight + shift["end"]
            if start_dt > now:
                continue  # Shift has not started yet

            start_reading, end_reading = fetch_start_end_reading(hist_cursor, history_table, start_dt, end_dt)
            if start_reading is None:
                if has_history and end_dt <= now:
                    empty += save_empty_reading(opt_cursor, optimizer_table, day, shift["reading_type"])
                continue

            if end_reading < start_reading:
                print(
                    f"[WARNING] {machine['SL_NO']} {day} {shift['name']}: {READING_COLUMN} went down "
                    f"({start_reading} -> {end_reading}), the machine counter was probably reset"
                )
            save_reading(opt_cursor, optimizer_table, day, shift["reading_type"], start_reading, end_reading)
            saved += 1

    print(
        f"[OPTIMIZED] {machine['SL_NO']} -> {OPTIMIZER_DB}.dbo.{optimizer_table} | "
        f"{saved} shift reading(s) saved, {empty} empty row(s) added"
    )


def run_cycle() -> None:
    now = datetime.now()
    print(f"\n--- Optimizer Cycle: {now:%d-%m-%Y %H:%M:%S} ---")

    ensure_optimizer_database()
    shifts = load_shifts()
    if not shifts:
        print(f"[INFO] No usable shifts in {DB_NAME}.dbo.{SHIFT_TABLE}. Add them in the Shift Master page.")
        return

    with closing(get_connection(DB_HISTORY)) as hist_conn, closing(get_connection(OPTIMIZER_DB)) as opt_conn:
        for machine in get_master_machines():
            try:
                optimize_machine(hist_conn.cursor(), opt_conn.cursor(), machine, shifts, now)
                opt_conn.commit()
            except pyodbc.Error as e:
                opt_conn.rollback()
                print(f"[ERROR] {machine['SL_NO']} (TAG_NO {machine['TAG_NO']}): {e}")


def main() -> None:
    print(f"Optimizer started (every {INTERVAL_MINUTES} min, today + last {BACKFILL_DAYS} days)...")
    try:
        while True:
            cycle_start = time.time()
            try:
                run_cycle()
            except pyodbc.Error as e:
                print(f"[ERROR] Cycle failed, will retry in the next cycle: {e}")

            elapsed = time.time() - cycle_start
            time.sleep(max(0, INTERVAL_MINUTES * 60 - elapsed))
    except KeyboardInterrupt:
        print("\nOptimizer stopped by user.")


if __name__ == "__main__":
    main()
