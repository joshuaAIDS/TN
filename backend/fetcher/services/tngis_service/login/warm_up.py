"""Get the GI Viewer ready before anyone asks: warm_up() at fetcher start, keep_alive() every minute.

warm_up: open the browser; if the kept profile still holds a login, use it (no captcha); else load and fill the
login form, so "Log in" only has to take the captcha picture.
keep_alive: while logged in and idle, touch the session now and then, and notice when TNGIS has ended it.
Both run on EXEC, so they never overlap a login or a lookup.
"""
import os
import sys
import time

from ..browser.ensure_browser import _ensure_browser
from ..config import KEEPALIVE_MIN, MAP_URL, PROFILE_DIR, WARMUP
from ..state import S
from .js import _LOGGED_IN_JS
from .session_lost import _session_lost
from .start_login import _fill_form


def warm_up_wanted() -> bool:
    """Warm up only when switched on, the login is configured, and not under the test runner."""
    configured = bool(os.environ.get("GIS_MOBILE") and os.environ.get("GIS_PASSWORD"))
    return WARMUP and configured and "pytest" not in sys.modules


def _restore(page) -> bool:
    """True if the kept profile is still logged in: the map page opens with no login form and a logout link."""
    try:
        page.goto(MAP_URL, timeout=60000, wait_until="domcontentloaded")
        for _ in range(16):                             # up to 4 s for the page to show who is logged in
            page.wait_for_timeout(250)
            st = page.evaluate(_LOGGED_IN_JS)
            if st["cap"] or st["pass"]:
                return False
            if st["out"]:
                return True
    except Exception as e:  # noqa: BLE001
        print(f"[tngis] could not check the kept login: {e}", flush=True)
    return False


def warm_up() -> dict:
    if not warm_up_wanted() or S["logged_in"]:
        return {"status": "skipped"}
    t0 = time.time()
    try:
        page = _ensure_browser()
        if PROFILE_DIR and _restore(page):
            S.update(logged_in=True, login_at=time.time(), last_used=time.time())
            print(f"[tngis] warm-up: kept login still valid, no captcha needed ({time.time() - t0:.1f} s)", flush=True)
            return {"status": "logged_in"}
        _fill_form(page)
        print(f"[tngis] warm-up: login form ready ({time.time() - t0:.1f} s)", flush=True)
        return {"status": "form_ready"}
    except Exception as e:  # noqa: BLE001  warm-up is best effort; "Log in" does the same steps again
        print(f"[tngis] warm-up failed: {e}", flush=True)
        return {"status": "failed"}


def keep_alive() -> None:
    if KEEPALIVE_MIN <= 0 or not S["logged_in"] or S.get("page") is None:
        return
    if time.time() - (S.get("last_used") or 0) < KEEPALIVE_MIN * 60:
        return
    page = S["page"]
    try:
        page.evaluate("() => fetch(location.href, {credentials: 'include', cache: 'no-store'}).then(r => r.status, () => 0)")
        if _session_lost(page):
            S["logged_in"] = False
            print("[tngis] keep-alive: the GI Viewer login has ended", flush=True)
    except Exception as e:  # noqa: BLE001
        print(f"[tngis] keep-alive failed: {e}", flush=True)
    S["last_used"] = time.time()
