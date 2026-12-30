# backend/utils/run_status.py


def derive_run_status(run_status: str | None) -> str:
    """Maps the raw MTConnect RunStatus to Running, Idle, Stopped or Offline."""
    run_upper = (run_status or "").strip().upper()

    if run_upper in ("ACTIVE", "EXECUTING", "RUNNING"):
        return "Running"
    if run_upper == "UNAVAILABLE":
        return "Offline"  # MTConnect word for "no connection to the machine"
    if run_upper in ("STOPPED", "INTERRUPTED", "PROGRAM_STOPPED", ""):
        return "Stopped"
    return "Idle"  # READY, IDLE, FEED_HOLD, OPTIONAL_STOP and anything unknown
