"""Andhra Pradesh portal routes: /api/ap/..."""
from fastapi import APIRouter
from pydantic import BaseModel

from core import session_store
from core.http import run_blocking, run_step, start_flow
from services import ap_portals, ap_temple_service

router = APIRouter(prefix="/api/ap", tags=["ap"])


class ApEcStart(BaseModel):
    sro: str
    doc_no: str
    year: str


class ApEcSubmit(BaseModel):
    session_id: str
    captcha_text: str


class ApTempleRequest(BaseModel):
    district: str
    taluk: str = ""
    mandal: str = ""
    village: str
    survey_no: str
    sub_division: str = ""


@router.get("/links")
async def links():
    return {"links": ap_portals.PORTAL_LINKS}


@router.get("/sros")
async def sros(q: str = "", district: str = "", limit: int = 25):
    items = await run_blocking(ap_portals.find_sros, q, max(1, min(limit, 300)), district)
    return {"sros": items, "total": len(ap_portals.load_sros())}


@router.post("/ec-start")
async def ec_start(payload: ApEcStart):
    return await start_flow(ap_portals.ec_start, payload.model_dump())


@router.post("/ec-submit")
async def ec_submit(payload: ApEcSubmit):
    res = await run_step(payload.session_id, ap_portals.ec_submit, payload.model_dump())
    if res.get("status") == "done":
        session_store.close_session(payload.session_id)
    return res


@router.post("/temple")
async def temple_lookup(payload: ApTempleRequest):
    return await run_blocking(ap_temple_service.lookup_temple_land, payload.model_dump())
