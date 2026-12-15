from fastapi import APIRouter
from pydantic import BaseModel

from core import session_store
from core.http import file_response, run_step, start_flow
from services import tslr_service

router = APIRouter(prefix="/api/tslr", tags=["tslr"])


class StartSearchRequest(BaseModel):
    district: str
    taluk: str = ""
    town: str = ""
    district_code: str = ""
    taluk_code: str = ""
    ward_no: str = ""
    block_no: str = ""
    survey_no: str = ""
    subdiv_no: str = ""
    mobile_no: str = ""


class ChooseRequest(BaseModel):
    session_id: str
    field: str
    value: str


class SendOtpRequest(BaseModel):
    session_id: str
    mobile_no: str


class SubmitOtpRequest(BaseModel):
    session_id: str
    otp_text: str = ""


@router.post("/start-search")
async def start_search(payload: StartSearchRequest):
    return await start_flow(tslr_service.start_search, payload.model_dump())


@router.post("/choose")
async def choose(payload: ChooseRequest):
    return await run_step(payload.session_id, tslr_service.choose, payload.field, payload.value.strip())


@router.post("/send-otp")
async def send_otp(payload: SendOtpRequest):
    return await run_step(payload.session_id, tslr_service.send_otp, payload.mobile_no.strip())


@router.post("/submit-otp")
async def submit_otp(payload: SubmitOtpRequest):
    result = await run_step(payload.session_id, tslr_service.submit_otp, payload.session_id,
                            payload.otp_text.strip())
    session_store.close_session(payload.session_id)
    return result


@router.get("/download/{sid}")
async def download(sid: str):
    return file_response(tslr_service.download_path(sid), filename="TSLR_Extract.pdf")
