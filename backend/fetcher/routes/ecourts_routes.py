from fastapi import APIRouter
from pydantic import BaseModel

from core import session_store
from core.http import run_step, start_flow
from services import ecourts_service

router = APIRouter(prefix="/api/ecourts", tags=["ecourts"])


class Party(BaseModel):
    name: str
    father: str = ""
    source: str = ""


class StartRequest(BaseModel):
    district: str
    taluk: str = ""
    state: str = ""
    parties: list[Party] = []


class CaptchaRequest(BaseModel):
    session_id: str
    complex: str


class SearchRequest(BaseModel):
    session_id: str
    complex: str
    party_name: str
    year: str
    case_status: str = "Pending"
    captcha_text: str
    parties: list[Party] = []


class SessionRequest(BaseModel):
    session_id: str


@router.post("/start")
async def start(payload: StartRequest):
    return await start_flow(ecourts_service.start, payload.model_dump())


@router.post("/captcha")
async def captcha(payload: CaptchaRequest):
    return await run_step(payload.session_id, ecourts_service.new_captcha, payload.complex)


@router.post("/search")
async def search(payload: SearchRequest):
    """One search; the session stays open for the next one until /close."""
    return await run_step(payload.session_id, ecourts_service.search, payload.model_dump())


@router.post("/close")
async def close(payload: SessionRequest):
    session_store.close_session(payload.session_id)
    return {"status": "closed"}
