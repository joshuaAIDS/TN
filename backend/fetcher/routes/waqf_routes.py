from fastapi import APIRouter
from pydantic import BaseModel

from core import session_store
from core.http import run_step, start_flow
from services import waqf_service

router = APIRouter(prefix="/api/waqf", tags=["waqf"])


class StartRequest(BaseModel):
    district: str = ""
    taluk: str = ""
    village: str = ""
    district_code: str = ""
    taluk_code: str = ""
    village_code: str = ""
    survey_no: str
    sub_division: str = ""


class SessionRequest(BaseModel):
    session_id: str


class SearchRequest(BaseModel):
    session_id: str
    captcha_text: str


@router.post("/start")
async def start(payload: StartRequest):
    return await start_flow(waqf_service.start, payload.model_dump())


@router.post("/captcha")
async def captcha(payload: SessionRequest):
    return await run_step(payload.session_id, waqf_service.new_captcha)


@router.post("/search")
async def search(payload: SearchRequest):
    result = await run_step(payload.session_id, waqf_service.search, payload.captcha_text)
    if result.get("status") != "captcha_wrong":
        session_store.close_session(payload.session_id)
    return result
