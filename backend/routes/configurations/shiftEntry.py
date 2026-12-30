# backend/routes/configurations/shiftEntry.py

from typing import Any, Literal

import pyodbc
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator, model_validator

from config.db_config import db_cursor
from config.settings import DB_MASTER, READING_TYPE, SHIFT_DETAILS_TABLE
from utils.security import get_current_user, require_roles

router = APIRouter(
    prefix="/api/configurations/shift-master",
    tags=["Shift Master Configuration"],
)

can_edit_shifts = require_roles("admin", "superadmin", "manager")

SHIFT_COLUMNS = """[ID], [Shiftname], [IsTodayNextDay],
                   [shiftStartTimeHours], [shiftStartTimeMinutes],
                   [shiftEndTimeHours], [shiftEndTimeMinutes]"""


class ShiftPayload(BaseModel):
    Shiftname: str
    IsTodayNextDay: Literal["Today", "NextDay"]  # Day the shift ends on, chosen by the user
    shiftStartTimeHours: int = Field(..., ge=0, le=23)
    shiftStartTimeMinutes: int = Field(..., ge=0, le=59)
    shiftEndTimeHours: int = Field(..., ge=0, le=23)
    shiftEndTimeMinutes: int = Field(..., ge=0, le=59)

    @field_validator("Shiftname")
    @classmethod
    def only_reading_type_shifts(cls, v: str) -> str:
        for name in READING_TYPE.values():
            if v.strip().lower() == name.lower():
                return name
        raise ValueError(f"Shift name must be one of: {', '.join(READING_TYPE.values())}.")

    @model_validator(mode="after")
    def times_must_fit_the_chosen_day(self) -> "ShiftPayload":
        start = (self.shiftStartTimeHours, self.shiftStartTimeMinutes)
        end = (self.shiftEndTimeHours, self.shiftEndTimeMinutes)
        if self.IsTodayNextDay == "Today" and end <= start:
            raise ValueError("End time must be after the start time when the shift ends Today.")
        if self.IsTodayNextDay == "NextDay" and end > start:
            raise ValueError("A shift cannot be longer than 24 hours.")
        return self

    def as_params(self) -> tuple[Any, ...]:
        return (
            self.Shiftname,
            self.IsTodayNextDay,
            self.shiftStartTimeHours,
            self.shiftStartTimeMinutes,
            self.shiftEndTimeHours,
            self.shiftEndTimeMinutes,
        )


def ensure_shift_details_table() -> None:
    """Creates dbo.ShiftDetails if it does not already exist in CUMI_MACHINE_MASTER."""
    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"""
            IF OBJECT_ID(N'dbo.[{SHIFT_DETAILS_TABLE}]', N'U') IS NULL
                CREATE TABLE dbo.[{SHIFT_DETAILS_TABLE}] (
                    [ID] INT IDENTITY(1,1) NOT NULL,
                    [Shiftname] VARCHAR(50) NULL,
                    [IsTodayNextDay] VARCHAR(30) NULL,
                    [shiftStartTimeHours] INT NULL,
                    [shiftStartTimeMinutes] INT NULL,
                    [shiftEndTimeHours] INT NULL,
                    [shiftEndTimeMinutes] INT NULL
                );
            """
        )


def _row_to_shift(row: pyodbc.Row) -> dict[str, Any]:
    name = (row.Shiftname or "").strip()
    reading_type = next(
        (number for number, allowed in READING_TYPE.items() if allowed.lower() == name.lower()),
        None,
    )
    return {
        "ID": row.ID,
        "ReadingType": reading_type,
        "Shiftname": name,
        "IsTodayNextDay": (row.IsTodayNextDay or "").strip(),
        "shiftStartTimeHours": row.shiftStartTimeHours,
        "shiftStartTimeMinutes": row.shiftStartTimeMinutes,
        "shiftEndTimeHours": row.shiftEndTimeHours,
        "shiftEndTimeMinutes": row.shiftEndTimeMinutes,
    }


def _get_shift(cursor: pyodbc.Cursor, shift_id: int) -> dict[str, Any]:
    cursor.execute(
        f"SELECT {SHIFT_COLUMNS} FROM dbo.[{SHIFT_DETAILS_TABLE}] WHERE [ID] = ?;",
        (shift_id,),
    )
    row = cursor.fetchone()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Shift with ID {shift_id} not found.",
        )
    return _row_to_shift(row)


def _reject_duplicate_name(cursor: pyodbc.Cursor, name: str, ignore_id: int = 0) -> None:
    cursor.execute(
        f"""
        SELECT TOP 1 [ID] FROM dbo.[{SHIFT_DETAILS_TABLE}]
        WHERE LOWER(LTRIM(RTRIM([Shiftname]))) = LOWER(?) AND [ID] <> ?;
        """,
        (name, ignore_id),
    )
    if cursor.fetchone():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"'{name}' already exists. Edit the existing entry instead.",
        )


@router.get("")
def list_shifts(
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Returns all shift timings plus the shift names that are allowed."""
    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(f"SELECT {SHIFT_COLUMNS} FROM dbo.[{SHIFT_DETAILS_TABLE}];")
        shifts = [_row_to_shift(r) for r in cursor.fetchall()]

    shifts.sort(key=lambda s: (s["ReadingType"] or len(READING_TYPE) + 1, s["ID"]))
    return {
        "shifts": shifts,
        "total": len(shifts),
        "allowed_shifts": [
            {"ReadingType": number, "Shiftname": name}
            for number, name in READING_TYPE.items()
        ],
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_shift(
    payload: ShiftPayload,
    _current_user: dict[str, Any] = Depends(can_edit_shifts),
) -> dict[str, Any]:
    with db_cursor(database=DB_MASTER) as cursor:
        _reject_duplicate_name(cursor, payload.Shiftname)
        cursor.execute(
            f"""
            INSERT INTO dbo.[{SHIFT_DETAILS_TABLE}] (
                [Shiftname], [IsTodayNextDay],
                [shiftStartTimeHours], [shiftStartTimeMinutes],
                [shiftEndTimeHours], [shiftEndTimeMinutes]
            )
            OUTPUT INSERTED.[ID]
            VALUES (?, ?, ?, ?, ?, ?);
            """,
            payload.as_params(),
        )
        created = _get_shift(cursor, cursor.fetchone()[0])
    return {"message": f"{payload.Shiftname} added successfully.", "shift": created}


@router.put("/{shift_id}")
def update_shift(
    shift_id: int,
    payload: ShiftPayload,
    _current_user: dict[str, Any] = Depends(can_edit_shifts),
) -> dict[str, Any]:
    with db_cursor(database=DB_MASTER) as cursor:
        _get_shift(cursor, shift_id)  # 404 if it does not exist
        _reject_duplicate_name(cursor, payload.Shiftname, ignore_id=shift_id)
        cursor.execute(
            f"""
            UPDATE dbo.[{SHIFT_DETAILS_TABLE}]
            SET [Shiftname] = ?,
                [IsTodayNextDay] = ?,
                [shiftStartTimeHours] = ?,
                [shiftStartTimeMinutes] = ?,
                [shiftEndTimeHours] = ?,
                [shiftEndTimeMinutes] = ?
            WHERE [ID] = ?;
            """,
            (*payload.as_params(), shift_id),
        )
        updated = _get_shift(cursor, shift_id)
    return {"message": f"{payload.Shiftname} updated successfully.", "shift": updated}


@router.delete("/{shift_id}")
def delete_shift(
    shift_id: int,
    _current_user: dict[str, Any] = Depends(can_edit_shifts),
) -> dict[str, str]:
    with db_cursor(database=DB_MASTER) as cursor:
        shift = _get_shift(cursor, shift_id)
        cursor.execute(
            f"DELETE FROM dbo.[{SHIFT_DETAILS_TABLE}] WHERE [ID] = ?;", (shift_id,)
        )
    return {"message": f"{shift['Shiftname']} deleted successfully."}
