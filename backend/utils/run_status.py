# backend/utils/run_status.py


def derive_run_status(run_status: str | None) -> str:
    """Maps the raw MTConnect RunStatus to Running, Idle or Stopped."""
    run_upper = (run_status or "").strip().upper()

    if run_upper in ("ACTIVE", "EXECUTING", "RUNNING"):
        return "Running"
    if run_upper in ("STOPPED", "INTERRUPTED", "PROGRAM_STOPPED", "UNAVAILABLE", ""):
        return "Stopped"
    return "Idle"  # READY, IDLE, FEED_HOLD, OPTIONAL_STOP and anything unknown
