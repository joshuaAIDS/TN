import re
import time

from playwright.sync_api import TimeoutError as PWTimeout

from core.errors import FetchError

from ..browser.click_text import _click_text
from ..browser.creds import _creds
from ..browser.debug import _debug
from ..browser.ensure_browser import _ensure_browser
from ..browser.wait_text import _wait_text
from ..config import FORM_FRESH_S, VIEWER_URL
from ..files.status_info import _status
from ..state import S
from .captcha_image import _captcha_image

_MOBILE = re.compile(r"Mobile", re.I)
_PASSWORD = re.compile(r"Password", re.I)


def _form_ready(page) -> bool:
    """The login form is on screen, filled, and recent enough that its captcha should still be accepted."""
    if not S.get("form_at") or time.time() - S["form_at"] > FORM_FRESH_S:
        return False
    try:
        return page.get_by_placeholder(re.compile(r"captcha", re.I)).first.is_visible()
    except Exception:
        return False


_PUBLIC_CHOSEN_JS = "() => { const r = document.getElementById('tabPublic'); return r ? r.checked : null; }"


def _choose_public(page) -> bool:
    """Pick the login form's Public tab (it is the default, so usually nothing is clicked).

    Never search for the text "Public": the page behind the login box lists dozens of "Public" badges, and
    clicking those (blocked by the box) cost 8 s each, 48 s per login.
    """
    try:
        if page.evaluate(_PUBLIC_CHOSEN_JS):
            return True
        page.locator("#public-tab, label[for='tabPublic']").first.click(timeout=3000)
        return True
    except Exception:  # noqa: BLE001  the tab moved: try the box's own "Public" text, once
        try:
            page.locator("#loginModal").get_by_text(re.compile(r"^\s*Public\s*$", re.I)).first.click(timeout=3000)
            return True
        except Exception:  # noqa: BLE001  Public is the default anyway; go on and fill the form
            print("[tngis] Public tab not found; using the form as shown", flush=True)
            return False


def _fill_form(page) -> None:
    """Open the GI Viewer's login form and fill the mobile number and password (everything but the captcha)."""
    mob, pwd = _creds()
    page.goto(VIEWER_URL, timeout=60000, wait_until="domcontentloaded")
    # The home page opens an Existing / New User chooser; otherwise the header has a login button.
    if not _wait_text(page, "Existing User", 7000):
        for t in ("Login", "Sign in", "Launch Viewer"):
            if _click_text(page, t, exact=False, timeout=4000):
                break
        _wait_text(page, "Existing User", 8000)
    _click_text(page, "Existing User")
    _choose_public(page)
    try:
        page.get_by_placeholder(_MOBILE).first.fill(mob, timeout=10000)
        page.get_by_placeholder(_PASSWORD).first.fill(pwd, timeout=5000)
    except PWTimeout:
        raise FetchError(f"The GI Viewer login form did not appear; the site may be slow or changed. "
                         f"Debug: {_debug('no_login_form')}", 502)
    S["form_at"] = time.time()


def start_login():
    _creds()
    page = _ensure_browser()
    if S["logged_in"]:
        return {"status": "logged_in", **_status()}
    t0 = time.time()
    if _form_ready(page):
        print("[tngis] login form already prepared", flush=True)
    else:
        _fill_form(page)
    img = _captcha_image(page)
    S["last_used"] = time.time()
    print(f"[tngis] captcha ready in {time.time() - t0:.1f} s", flush=True)
    return {"status": "captcha", "captcha_image_base64": img}
