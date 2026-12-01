# backend/routes/configurations/masterEntry.py

import ipaddress
from typing import Any

import pyodbc
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from config.db_config import db_cursor
from config.settings import DB_MASTER, MACHINE_MASTER_TABLE
from utils.security import get_current_user

router = APIRouter(
    prefix="/api/configurations/machine-master",
    tags=["Machine Master Configuration"],
)


class MachineMasterPayload(BaseModel):
    SL_NO: int = Field(..., ge=1)
    TAG_NO: str = Field(..., min_length=1, max_length=50)
    order_no: int = Field(..., ge=1)
    MachineName: str = Field(..., min_length=1, max_length=100)
    DisplayName: str = Field(..., min_length=1, max_length=100)
    ip_address: str = Field(..., min_length=7, max_length=45)
    PORT_NO: int = Field(..., ge=1, le=65535)

    @field_validator("TAG_NO", "MachineName", "DisplayName")
    @classmethod
    def strip_strings(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank or whitespace only.")
        return cleaned

    @field_validator("ip_address")
    @classmethod
    def validate_ip(cls, v: str) -> str:
        cleaned = v.strip()
        try:
            ipaddress.ip_address(cleaned)
        except ValueError as exc:
            raise ValueError(f"Invalid IP address '{cleaned}'.") from exc
        return cleaned


def _row_to_machine(row: Any) -> dict[str, Any]:
    return {
        "SL_NO": int(row.SL_NO),
        "TAG_NO": str(row.TAG_NO).strip() if row.TAG_NO is not None else "",
        "order_no": int(row.order_no) if row.order_no is not None else 0,
        "MachineName": (
            str(row.MachineName).strip() if row.MachineName is not None else ""
        ),
        "DisplayName": (
            str(row.DisplayName).strip() if row.DisplayName is not None else ""
        ),
        "ip_address": (
            str(row.ip_address).strip() if row.ip_address is not None else ""
        ),
        "PORT_NO": int(row.PORT_NO) if row.PORT_NO is not None else 0,
    }


def _is_sl_no_identity(cursor: pyodbc.Cursor) -> bool:
    """Checks whether dbo.MachineMaster.SL_NO is configured as an IDENTITY column."""
    cursor.execute(
        """
        SELECT COLUMNPROPERTY(
            OBJECT_ID(?),
            'SL_NO',
            'IsIdentity'
        );
        """,
        (f"dbo.[{MACHINE_MASTER_TABLE}]",),
    )
    row = cursor.fetchone()
    return bool(row and row[0] == 1)


def ensure_machine_master_table() -> None:
    """Creates dbo.MachineMaster if it does not already exist in CUMI_MACHINE_MASTER."""
    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"""
            IF OBJECT_ID(N'dbo.[{MACHINE_MASTER_TABLE}]', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.[{MACHINE_MASTER_TABLE}] (
                    [SL_NO] INT PRIMARY KEY,
                    [TAG_NO] VARCHAR(50) NOT NULL UNIQUE,
                    [order_no] INT NOT NULL,
                    [MachineName] VARCHAR(100) NOT NULL,
                    [DisplayName] VARCHAR(100) NOT NULL,
                    [ip_address] VARCHAR(45) NOT NULL,
                    [PORT_NO] INT NOT NULL
                );
            END
            """
        )


def _require_admin_role(user: dict[str, Any]) -> None:
    if user.get("role") not in ("admin", "superadmin", "manager"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admin, superadmin, or manager can modify Machine Master records.",
        )


@router.get("")
def list_machines(
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Returns all records from [CUMI_MACHINE_MASTER].[dbo].[MachineMaster]."""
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
        machines = [_row_to_machine(r) for r in rows]
        next_order = max((m["order_no"] for m in machines), default=0) + 1
        next_sl_no = max((m["SL_NO"] for m in machines), default=0) + 1
        return {
            "machines": machines,
            "total": len(machines),
            "next_order_no": next_order,
            "next_sl_no": next_sl_no,
        }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_machine(
    payload: MachineMasterPayload,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Inserts a new machine entry with user-specified SL_NO into dbo.MachineMaster."""
    _require_admin_role(current_user)

    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"""
            SELECT TOP 1 [SL_NO]
            FROM dbo.[{MACHINE_MASTER_TABLE}]
            WHERE [SL_NO] = ?;
            """,
            (payload.SL_NO,),
        )
        if cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Serial Number (SL_NO) '{payload.SL_NO}' already exists.",
            )

        cursor.execute(
            f"""
            SELECT TOP 1 [SL_NO]
            FROM dbo.[{MACHINE_MASTER_TABLE}]
            WHERE UPPER(LTRIM(RTRIM([TAG_NO]))) = UPPER(?);
            """,
            (payload.TAG_NO,),
        )
        if cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"TAG_NO '{payload.TAG_NO}' already exists.",
            )

        has_identity = _is_sl_no_identity(cursor)
        if has_identity:
            cursor.execute(f"SET IDENTITY_INSERT dbo.[{MACHINE_MASTER_TABLE}] ON;")

        try:
            cursor.execute(
                f"""
                INSERT INTO dbo.[{MACHINE_MASTER_TABLE}] (
                    [SL_NO], [TAG_NO], [order_no], [MachineName], [DisplayName], [ip_address], [PORT_NO]
                )
                OUTPUT INSERTED.[SL_NO], INSERTED.[TAG_NO], INSERTED.[order_no],
                       INSERTED.[MachineName], INSERTED.[DisplayName],
                       INSERTED.[ip_address], INSERTED.[PORT_NO]
                VALUES (?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    payload.SL_NO,
                    payload.TAG_NO,
                    payload.order_no,
                    payload.MachineName,
                    payload.DisplayName,
                    payload.ip_address,
                    payload.PORT_NO,
                ),
            )
            created = _row_to_machine(cursor.fetchone())
        finally:
            if has_identity:
                cursor.execute(f"SET IDENTITY_INSERT dbo.[{MACHINE_MASTER_TABLE}] OFF;")

        return {
            "message": "Machine added successfully.",
            "machine": created,
        }


@router.put("/{original_sl_no}")
def update_machine(
    original_sl_no: int,
    payload: MachineMasterPayload,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Updates an existing machine entry identified by original_sl_no (supports updating SL_NO too)."""
    _require_admin_role(current_user)

    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"SELECT [SL_NO] FROM dbo.[{MACHINE_MASTER_TABLE}] WHERE [SL_NO] = ?;",
            (original_sl_no,),
        )
        if not cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Machine with SL_NO {original_sl_no} not found.",
            )

        if payload.SL_NO != original_sl_no:
            cursor.execute(
                f"SELECT TOP 1 [SL_NO] FROM dbo.[{MACHINE_MASTER_TABLE}] WHERE [SL_NO] = ?;",
                (payload.SL_NO,),
            )
            if cursor.fetchone():
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Serial Number (SL_NO) '{payload.SL_NO}' is already used by another machine.",
                )

        cursor.execute(
            f"""
            SELECT TOP 1 [SL_NO]
            FROM dbo.[{MACHINE_MASTER_TABLE}]
            WHERE UPPER(LTRIM(RTRIM([TAG_NO]))) = UPPER(?)
              AND [SL_NO] <> ?;
            """,
            (payload.TAG_NO, original_sl_no),
        )
        if cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Another machine already uses TAG_NO '{payload.TAG_NO}'.",
            )

        # If SL_NO is an IDENTITY column and user changed SL_NO, recreate row with IDENTITY_INSERT
        if payload.SL_NO != original_sl_no and _is_sl_no_identity(cursor):
            cursor.execute(
                f"DELETE FROM dbo.[{MACHINE_MASTER_TABLE}] WHERE [SL_NO] = ?;",
                (original_sl_no,),
            )
            cursor.execute(f"SET IDENTITY_INSERT dbo.[{MACHINE_MASTER_TABLE}] ON;")
            try:
                cursor.execute(
                    f"""
                    INSERT INTO dbo.[{MACHINE_MASTER_TABLE}] (
                        [SL_NO], [TAG_NO], [order_no], [MachineName], [DisplayName], [ip_address], [PORT_NO]
                    )
                    OUTPUT INSERTED.[SL_NO], INSERTED.[TAG_NO], INSERTED.[order_no],
                           INSERTED.[MachineName], INSERTED.[DisplayName],
                           INSERTED.[ip_address], INSERTED.[PORT_NO]
                    VALUES (?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        payload.SL_NO,
                        payload.TAG_NO,
                        payload.order_no,
                        payload.MachineName,
                        payload.DisplayName,
                        payload.ip_address,
                        payload.PORT_NO,
                    ),
                )
                updated = _row_to_machine(cursor.fetchone())
            finally:
                cursor.execute(f"SET IDENTITY_INSERT dbo.[{MACHINE_MASTER_TABLE}] OFF;")
        else:
            set_sl_no_clause = (
                "[SL_NO] = ?," if not _is_sl_no_identity(cursor) else ""
            )
            params: list[Any] = []
            if set_sl_no_clause:
                params.append(payload.SL_NO)
            params.extend(
                [
                    payload.TAG_NO,
                    payload.order_no,
                    payload.MachineName,
                    payload.DisplayName,
                    payload.ip_address,
                    payload.PORT_NO,
                    original_sl_no,
                ]
            )

            cursor.execute(
                f"""
                UPDATE dbo.[{MACHINE_MASTER_TABLE}]
                SET {set_sl_no_clause}
                    [TAG_NO] = ?,
                    [order_no] = ?,
                    [MachineName] = ?,
                    [DisplayName] = ?,
                    [ip_address] = ?,
                    [PORT_NO] = ?
                OUTPUT INSERTED.[SL_NO], INSERTED.[TAG_NO], INSERTED.[order_no],
                       INSERTED.[MachineName], INSERTED.[DisplayName],
                       INSERTED.[ip_address], INSERTED.[PORT_NO]
                WHERE [SL_NO] = ?;
                """,
                tuple(params),
            )
            updated = _row_to_machine(cursor.fetchone())

        return {
            "message": "Machine updated successfully.",
            "machine": updated,
        }


@router.delete("/{sl_no}")
def delete_machine(
    sl_no: int,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    """Deletes a machine entry by SL_NO."""
    _require_admin_role(current_user)

    with db_cursor(database=DB_MASTER) as cursor:
        cursor.execute(
            f"DELETE FROM dbo.[{MACHINE_MASTER_TABLE}] WHERE [SL_NO] = ?;",
            (sl_no,),
        )
        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Machine with SL_NO {sl_no} not found.",
            )
    return {"message": f"Machine SL_NO {sl_no} deleted successfully."}