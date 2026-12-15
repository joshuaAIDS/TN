"""Upload an EC or Patta file and read it (see services/uploads.py)."""
from fastapi import APIRouter
from pydantic import BaseModel

from core.http import run_blocking
from services import uploads

router = APIRouter(prefix="/api/upload", tags=["upload"])


class UploadRequest(BaseModel):
    kind: str = "auto"          # "ec" | "patta" | "auto"
    filename: str = "upload.pdf"
    data_base64: str


@router.post("/file")
async def upload_file(payload: UploadRequest):
    return await run_blocking(uploads.analyse_upload, payload.kind.strip().lower(), payload.filename,
                              payload.data_base64)
