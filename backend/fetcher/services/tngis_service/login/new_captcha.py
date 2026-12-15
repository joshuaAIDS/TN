import re
import time

from ..browser.ensure_browser import _ensure_browser
from .captcha_image import _captcha_image
from .start_login import _fill_form

# The Public login's own refresh button first; the others are fallbacks if the page changes.
_REFRESH = ("#publicRefreshCaptcha", "#loginModal [title*='refresh' i]", "[title*='refresh' i]",
            "[aria-label*='refresh' i]", ".fa-refresh, .fa-rotate-right, .bi-arrow-clockwise")


def _captcha_box_shown(page) -> bool:
    try:
        return page.get_by_placeholder(re.compile(r"captcha", re.I)).first.is_visible()
    except Exception:
        return False


def new_captcha():
    """A new captcha picture. If the login form has gone (the page went blank or TNGIS reset it while it sat
    idle), it is loaded and filled again instead of failing with "no captcha box"."""
    page = _ensure_browser()
    if not _captcha_box_shown(page):
        print("[tngis] login form gone; loading it again for a new captcha", flush=True)
        t0 = time.time()
        _fill_form(page)
        img = _captcha_image(page)
        print(f"[tngis] captcha ready in {time.time() - t0:.1f} s (form reloaded)", flush=True)
        return {"status": "captcha", "captcha_image_base64": img}
    for sel in _REFRESH:
        try:
            page.locator(sel).first.click(timeout=2000)
            break
        except Exception:
            continue
    page.wait_for_timeout(400)                          # the new picture is drawn in place
    return {"status": "captcha", "captcha_image_base64": _captcha_image(page)}
