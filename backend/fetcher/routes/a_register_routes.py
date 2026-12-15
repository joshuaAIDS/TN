from fastapi import APIRouter
from pydantic import BaseModel

from core import session_store
from core.http import file_response, run_step, start_flow
from services import a_register_service

router = APIRouter(prefix="/api/a-register", tags=["a-register"])


class StartSearchRequest(BaseModel):
    district: str
    taluk: str
    village: str
    district_code: str = ""
    taluk_code: str = ""
    village_code: str = ""
    survey_no: str
    sub_division: str = ""
    natham: bool = False
    mobile_no: str = ""


class SendOtpRequest(BaseModel):
    session_id: str
    mobile_no: str


class SubmitOtpRequest(BaseModel):
    session_id: str
    otp_text: str = ""


@router.post("/start-search")
async def start_search(payload: StartSearchRequest):
    return await start_flow(a_register_service.start_search, payload.model_dump())


@router.post("/send-otp")
async def send_otp(payload: SendOtpRequest):
    return await run_step(payload.session_id, a_register_service.send_otp, payload.mobile_no.strip())


@router.post("/submit-otp")
async def submit_otp(payload: SubmitOtpRequest):
    result = await run_step(payload.session_id, a_register_service.submit_otp, payload.session_id,
                            payload.otp_text.strip())
    session_store.close_session(payload.session_id)
    return result


@router.get("/download/{sid}")
async def download(sid: str):
    return file_response(a_register_service.download_path(sid), filename="A_Register_Extract.pdf")
