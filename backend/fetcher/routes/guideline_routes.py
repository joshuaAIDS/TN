"""Guideline value from tnreginet (no captcha): POST /api/guideline/lookup; sale-deed rates: GET /api/guideline/rates"""
from fastapi import APIRouter
from pydantic import BaseModel

from core.http import run_blocking
from services import guideline_service

router = APIRouter(prefix="/api/guideline", tags=["guideline"])


class LookupIn(BaseModel):
    survey_no: str
    sub_division: str = ""
    district: str = ""
    village: str = ""
    reg_district: str = ""      # from the EC step, if it ran
    sro: str = ""
    reg_village: str = ""


@router.post("/lookup")
async def lookup(payload: LookupIn):
    return await run_blocking(guideline_service.lookup, payload.model_dump())


@router.get("/rates")
async def rates(state: str | None = None):
    return guideline_service.rates(state)
