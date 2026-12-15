from fastapi import APIRouter
from pydantic import BaseModel

from core import session_store
from core.http import file_response, run_blocking, run_step, start_flow
from services import subdivisions_service, uploads, view_patta_service

router = APIRouter(prefix="/api/view-patta", tags=["view-patta"])


class StartSearchRequest(BaseModel):
    district: str
    taluk: str
    village: str
    district_code: str = ""     # TN revenue codes from the map (e.g. 22 / 14 / 036)
    taluk_code: str = ""
    village_code: str = ""
    mobile_no: str = ""
    search_by: str = "patta"      # "patta" | "survey"
    patta_no: str = ""
    survey_no: str = ""
    sub_division: str = ""


class SendOtpRequest(BaseModel):
    session_id: str
    mobile_no: str


class SubmitOtpRequest(BaseModel):
    session_id: str
    otp_text: str = ""


@router.get("/hierarchy")
async def hierarchy():
    return view_patta_service.get_hierarchy()


@router.get("/villages")
async def villages(district: str, taluk: str):
    return await run_blocking(view_patta_service.get_villages, district, taluk)


@router.get("/subdivisions")
async def subdivisions(district: str, taluk: str, village: str, survey: str):
    """Sub-divisions eservices lists today for a survey number; codes are the map's revenue codes."""
    return await run_blocking(subdivisions_service.lookup, district, taluk, village, survey)


@router.post("/start-search")
async def start_search(payload: StartSearchRequest):
    return await start_flow(view_patta_service.start_search, payload.model_dump())


@router.post("/send-otp")
async def send_otp(payload: SendOtpRequest):
    return await run_step(payload.session_id, view_patta_service.send_otp, payload.mobile_no.strip())


@router.post("/submit-otp")
async def submit_otp(payload: SubmitOtpRequest):
    result = await run_step(payload.session_id, view_patta_service.submit_otp, payload.session_id,
                            payload.otp_text.strip())
    session_store.close_session(payload.session_id)
    if result.get("status") == "success":
        try:   # read-only extras for the land report; the record itself is returned unchanged
            result["summary"] = uploads.patta_summary(result.get("raw_text", ""), result.get("rows") or [])
        except Exception as e:  # noqa: BLE001
            print(f"[view-patta] summary for the report failed (record still shown): {e}")
    return result


@router.get("/download/{sid}")
async def download(sid: str):
    return file_response(view_patta_service.download_path(sid), filename="Patta_Chitta_Record.pdf", inline=False)
