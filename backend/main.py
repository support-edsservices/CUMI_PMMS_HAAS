# backend/main.py

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

from config.db_config import check_db_health, ensure_auth_tables
from config.settings import (
    BACKEND_HOST,
    BACKEND_PORT,
    CORS_ORIGINS,
    CORS_ORIGIN_REGEX,
)
from routes.auth.auth_routes import router as auth_router
from routes.configurations.masterEntry import (
    ensure_machine_master_table,
    router as master_entry_router,
)
from routes.configurations.shiftEntry import (
    ensure_shift_details_table,
    router as shift_entry_router,
)
from routes.live.liveAlarms import router as live_alarms_router
from routes.live.liveDashboard import router as live_dashboard_router
from routes.live.machineInspector import router as machine_inspector_router
from routes.history.alarmHistory import router as alarm_history_router
from routes.history.timeline import router as timeline_router
from routes.history.utilization import router as utilization_router



@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        ensure_auth_tables()
        print("[STARTUP] Auth tables verified in CUMI_MACHINE_MASTER.")
    except Exception as exc:
        print(f"[STARTUP WARNING] Could not verify auth tables: {exc}")
    try:
        ensure_shift_details_table()
        print("[STARTUP] ShiftDetails table verified in CUMI_MACHINE_MASTER.")
    except Exception as exc:
        print(f"[STARTUP WARNING] Could not verify ShiftDetails table: {exc}")
    yield


app = FastAPI(
    title="CUMI_PMMS API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(master_entry_router)
app.include_router(shift_entry_router)
app.include_router(live_dashboard_router)
app.include_router(machine_inspector_router)
app.include_router(live_alarms_router)
app.include_router(alarm_history_router)
app.include_router(timeline_router)
app.include_router(utilization_router)


@app.get("/health")
def health_check():
    db_ok = check_db_health()
    return {
        "status": "ok" if db_ok else "degraded",
        "database": "connected" if db_ok else "unavailable",
    }


if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=BACKEND_HOST,
        port=BACKEND_PORT,
        reload=False,
    )
