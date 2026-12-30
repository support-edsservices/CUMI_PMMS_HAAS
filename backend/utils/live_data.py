# backend/utils/live_data.py

import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from config.settings import OFFLINE_AFTER_SECONDS, ONLINE_JSON_PATH
from utils.run_status import derive_run_status


def read_live_data(sl_no: int) -> tuple[dict[str, Any], str | None]:
    """
    Reads <ONLINE_JSON_PATH>/<sl_no>.json.
    Returns (data, offline reason). The reason is None while the machine is communicating.
    When it is offline, the data is the last known data, or empty when there is none.
    """
    json_file = Path(ONLINE_JSON_PATH) / f"{sl_no}.json"
    try:
        updated_at = datetime.fromtimestamp(json_file.stat().st_mtime)
        data = json.loads(json_file.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        return {}, f"No live data received yet ({json_file.name} not found)."
    except (OSError, ValueError):
        return {}, f"The live data file {json_file.name} cannot be read."

    values = data.get("values") if isinstance(data, dict) else None
    if not isinstance(values, dict) or not values:
        return {}, f"The live data file {json_file.name} has no values."

    # The collector stops updating the file when it cannot reach the machine
    if datetime.now() - updated_at > timedelta(seconds=OFFLINE_AFTER_SECONDS):
        return data, f"No new data since {updated_at:%d-%m-%Y %H:%M}."

    # The MTConnect agent answers, but it has no connection to the controller
    if (
        str(values.get("Availability", "")).strip().upper() == "UNAVAILABLE"
        or derive_run_status(values.get("RunStatus")) == "Offline"
    ):
        return data, "The machine controller reports UNAVAILABLE."

    return data, None
