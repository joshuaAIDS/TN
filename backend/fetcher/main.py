"""Document fetcher for the PlotChoice map (python -m uvicorn main:app --port 8001).

Drives Chromium (Playwright) on the government portals; the person types each OTP or captcha.
"""
import asyncio

from fastapi import FastAPI

from core import session_store
from routes.ec_routes import router as ec_router
from routes.fmb_routes import router as fmb_router
from routes.view_patta_routes import router as view_patta_router
from routes.report_routes import router as report_router
from routes.upload_routes import router as upload_router
from routes.a_register_routes import router as a_register_router
from routes.tslr_routes import router as tslr_router
from routes.waqf_routes import router as waqf_router
from routes.hrce_routes import router as hrce_router
from routes.tngis_routes import router as tngis_router
from routes.guideline_routes import router as guideline_router
from routes.ecourts_routes import router as ecourts_router
from routes.ap_routes import router as ap_router

app = FastAPI(title="PlotChoice Document Fetcher", version="1.0.0")


@app.on_event("startup")
async def _start_session_reaper():
    session_store.start_reaper()


@app.on_event("startup")
async def _tngis_ready():
    """Prepare the GI Viewer login in the background, then keep an idle login alive (both on the TNGIS thread)."""
    from services import tngis_service as T

    if not T.warm_up_wanted():
        return
    loop = asyncio.get_running_loop()
    loop.run_in_executor(T.EXEC, T.warm_up)

    async def _keep_alive():
        while True:
            await asyncio.sleep(60)
            try:
                await loop.run_in_executor(T.EXEC, T.keep_alive)
            except Exception as e:  # noqa: BLE001  the timer must keep running
                print(f"[tngis] keep-alive: {e}", flush=True)
    loop.create_task(_keep_alive())


@app.get("/health")
async def health():
    return {"status": "ok", "services": ["view-patta", "fmb", "ec", "a-register", "tslr", "waqf", "hrce", "tngis", "guideline", "ecourts", "ap"]}


app.include_router(view_patta_router)
app.include_router(fmb_router)
app.include_router(ec_router)
app.include_router(report_router)
app.include_router(upload_router)
app.include_router(a_register_router)
app.include_router(tslr_router)
app.include_router(waqf_router)
app.include_router(hrce_router)
app.include_router(tngis_router)
app.include_router(guideline_router)
app.include_router(ecourts_router)
app.include_router(ap_router)