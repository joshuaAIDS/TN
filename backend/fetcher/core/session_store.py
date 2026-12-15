import asyncio
import os
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Optional

from core.errors import FetchError

SESSION_TTL_SECONDS = 5 * 60
# Each session holds a Chromium (~150-300 MB). Cap them so a burst of users can't exhaust RAM.
MAX_SESSIONS = int(os.environ.get("MAX_SESSIONS", "6"))
REAPER_INTERVAL_SECONDS = 60
# Fetched documents contain personal data (owner names, EC entries): don't keep them around.
DOWNLOAD_RETENTION_SECONDS = int(os.environ.get("DOWNLOAD_RETENTION_SECONDS", str(15 * 60)))
DOWNLOADS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "downloads")

SESSION_GONE = "This search session has expired. Start the search again."

_sessions: dict[str, dict[str, Any]] = {}
_lock = threading.Lock()


def create_session() -> str:
    sid = str(uuid.uuid4())
    with _lock:
        if len(_sessions) >= MAX_SESSIONS:
            raise FetchError("Too many searches are in progress. Try again in a minute.", 503)
        executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix=f"pw-{sid[:8]}")
        _sessions[sid] = {
            "executor": executor,
            "created_at": time.time(),
            "state": {},
            "busy": False,
        }
    return sid


def _get(sid: str) -> Optional[dict[str, Any]]:
    with _lock:
        return _sessions.get(sid)


def get_state(sid: str) -> dict[str, Any]:
    session = _get(sid)
    if session is None:
        raise FetchError(SESSION_GONE, 404)
    return session["state"]


async def run_in_session(sid: str, fn: Callable, *args) -> Any:
    with _lock:
        session = _sessions.get(sid)
        if session is None:
            raise FetchError(SESSION_GONE, 404)
        if session["busy"]:
            # A queued duplicate could run after the first request has closed the browser.
            raise FetchError("This search is already being processed. Wait for it to finish.", 409)
        session["busy"] = True

    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(session["executor"], fn, *args)
    finally:
        with _lock:
            if sid in _sessions:
                _sessions[sid]["busy"] = False


def close_session(sid: str) -> None:
    with _lock:
        session = _sessions.pop(sid, None)
    if session is None:
        return

    def _do_close() -> None:
        state = session["state"]
        for key in ("page", "context", "browser"):
            obj = state.get(key)
            if obj is not None:
                try:
                    obj.close()
                except Exception:
                    pass
        playwright = state.get("playwright")
        if playwright is not None:
            try:
                playwright.stop()
            except Exception:
                pass

    try:
        session["executor"].submit(_do_close).result(timeout=15)
    except Exception:
        pass
    session["executor"].shutdown(wait=False)


def cleanup_stale_sessions() -> None:
    now = time.time()
    with _lock:
        stale = [sid for sid, s in _sessions.items() if now - s["created_at"] > SESSION_TTL_SECONDS]
    for sid in stale:
        close_session(sid)


def sweep_downloads(max_age_seconds: int = DOWNLOAD_RETENTION_SECONDS) -> int:
    """Delete fetched documents older than max_age_seconds; returns how many were removed."""
    removed, cutoff = 0, time.time() - max_age_seconds
    for root, _dirs, files in os.walk(DOWNLOADS_DIR):
        for name in files:
            path = os.path.join(root, name)
            try:
                if os.path.getmtime(path) < cutoff:
                    os.remove(path)
                    removed += 1
            except OSError:
                pass
    return removed


def start_reaper(interval: int = REAPER_INTERVAL_SECONDS) -> "asyncio.Task":
    """Start the background task that closes abandoned sessions and deletes old downloads."""
    async def _reaper() -> None:
        while True:
            await asyncio.sleep(interval)
            try:
                await asyncio.to_thread(cleanup_stale_sessions)
                await asyncio.to_thread(sweep_downloads)
            except Exception as e:  # noqa: BLE001  the reaper must keep running
                print(f"[session-reaper] {e}")
    return asyncio.get_running_loop().create_task(_reaper())
