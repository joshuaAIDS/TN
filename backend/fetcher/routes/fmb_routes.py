from fastapi import APIRouter
from pydantic import BaseModel

from core import session_store
from core.http import file_response, run_blocking, run_step, start_flow
from services import fmb_service

router = APIRouter(prefix="/api/fmb", tags=["fmb"])


class StartSearchRequest(BaseModel):
    district: str
    taluk: str
    village: str
    district_code: str = ""     # TN revenue codes from the map (e.g. 22 / 14 / 036)
    taluk_code: str = ""
    village_code: str = ""
    survey_no: str
    subdiv_no: str = "-"
    mobile_no: str = ""


class SendOtpRequest(BaseModel):
    session_id: str
    mobile_no: str


class SubmitOtpRequest(BaseModel):
    session_id: str
    otp_text: str = ""


@router.get("/hierarchy")
async def hierarchy():
    return fmb_service.get_hierarchy()


@router.get("/villages")
async def villages(district: str, taluk: str):
    return await run_blocking(fmb_service.get_villages, district, taluk)


@router.post("/start-search")
async def start_search(payload: StartSearchRequest):
    return await start_flow(fmb_service.start_search, payload.model_dump())


@router.post("/send-otp")
async def send_otp(payload: SendOtpRequest):
    return await run_step(payload.session_id, fmb_service.send_otp, payload.mobile_no.strip())


@router.post("/submit-otp")
async def submit_otp(payload: SubmitOtpRequest):
    result = await run_step(payload.session_id, fmb_service.submit_otp, payload.otp_text.strip())
    session_store.close_session(payload.session_id)
    return result


@router.get("/results/{filename}")
async def get_result(filename: str):
    return file_response(fmb_service.result_path(filename))
