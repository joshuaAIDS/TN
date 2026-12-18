"""Tamil Nadu HR&CE Temple Land Register routes: /api/hrce/..."""
from fastapi import APIRouter
from pydantic import BaseModel

from core import session_store
from core.http import run_step, start_flow
from services import hrce_service

router = APIRouter(prefix="/api/hrce", tags=["hrce"])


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


class SendOtpRequest(BaseModel):
    session_id: str
    mobile_no: str
    captcha_text: str


class SubmitOtpRequest(BaseModel):
    session_id: str
    otp_text: str


@router.post("/start")
async def start(payload: StartRequest):
    return await start_flow(hrce_service.start, payload.model_dump())


@router.post("/captcha")
async def captcha(payload: SessionRequest):
    return await run_step(payload.session_id, hrce_service.new_captcha)


@router.post("/send-otp")
async def send_otp(payload: SendOtpRequest):
    res = await run_step(payload.session_id, hrce_service.send_otp, payload.model_dump())
    if res.get("status") in ("hrce", "check", "clear"):
        session_store.close_session(payload.session_id)
    return res


@router.post("/submit-otp")
async def submit_otp(payload: SubmitOtpRequest):
    res = await run_step(payload.session_id, hrce_service.submit_otp, payload.model_dump())
    if res.get("status") not in ("otp_wrong", "captcha_wrong"):
        session_store.close_session(payload.session_id)
    return res
