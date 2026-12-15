"""Route helpers shared by the portal routers."""
import os
from typing import Any, Callable

from fastapi import HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse

from core import session_store
from core.errors import FetchError, to_http_exception

FILE_GONE = "This file has expired or was not found. Fetch the record again."


async def start_flow(fn: Callable, params: dict) -> dict:
    """Open a session, run its first step and return the session id with the step's result."""
    session_store.cleanup_stale_sessions()
    try:
        sid = session_store.create_session()
    except FetchError as e:
        raise to_http_exception(e)
    try:
        result = await session_store.run_in_session(sid, fn, session_store.get_state(sid), params)
    except FetchError as e:
        session_store.close_session(sid)
        raise to_http_exception(e)
    return {"session_id": sid, **result}


async def run_step(sid: str, fn: Callable, *args) -> Any:
    """Run fn(state, *args) in the session's browser thread."""
    try:
        return await session_store.run_in_session(sid, fn, session_store.get_state(sid), *args)
    except FetchError as e:
        raise to_http_exception(e)


async def run_blocking(fn: Callable, *args) -> Any:
    """Run a blocking call off the event loop, mapping FetchError to an HTTP error."""
    try:
        return await run_in_threadpool(fn, *args)
    except FetchError as e:
        raise to_http_exception(e)


def file_response(path: str, filename: str | None = None, media_type: str | None = "application/pdf",
                  inline: bool = True) -> FileResponse:
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail=FILE_GONE)
    return FileResponse(path, filename=filename, media_type=media_type,
                        content_disposition_type="inline" if inline else "attachment")
