import re
import time

from core.errors import FetchError

from ..browser.ensure_browser import _ensure_browser
from ..files.status_info import _status
from ..state import S
from ..viewer.open_viewer import _open_viewer
from .js import _LOGGED_IN_JS
from .safe_captcha import _safe_captcha
from .visible_message import _visible_message


_SUBMIT_JS = r"""() => {
  // the "Login →" button INSIDE the login form (next to the captcha), not the header's "Login" button
  const input = [...document.querySelectorAll('input')].find(i => /captcha/i.test(i.placeholder || '') && i.offsetParent !== null);
  let el = input;
  for (let up = 0; up < 8 && el; up++) {
    el = el.parentElement; if (!el) break;
    const b = [...el.querySelectorAll('button, input[type=submit], a')].find(x => /log\s*in/i.test(x.innerText || x.value || '') && x.offsetParent !== null);
    if (b) { b.setAttribute('data-pc-submit', '1'); return true; }
  }
  return false;
}"""

POLL_MS = 250
GONE_POLLS = 4          # form gone for 1 s with no answer seen from the login request: count it as logged in
MAX_POLLS = 80          # 20 s


def login_confirmed(st: dict, gone: int, resp, sent_at: float) -> bool:
    """Decide from one poll whether the login went through.

    st = _LOGGED_IN_JS result, gone = polls in a row without the form, resp = S["login_resp"] (status, time).
    The viewer's own login request answering 2xx, with the form gone, confirms it at once; otherwise a logout
    link, or the form staying gone for GONE_POLLS polls (a quick redraw is not a login).
    """
    form = st["cap"] or st["pass"]
    if form:
        return False
    if resp and resp[1] >= sent_at and 200 <= resp[0] < 300:
        return True
    return bool(st["out"]) or gone >= GONE_POLLS


def submit_login(captcha_text):
    page = _ensure_browser()
    if not captcha_text.strip():
        raise FetchError("Type the captcha shown.", 400)
    box = page.get_by_placeholder(re.compile(r"captcha", re.I)).first
    box.fill(captcha_text.strip())
    S["dialogs"] = []
    sent_at = time.time()
    if page.evaluate(_SUBMIT_JS):
        page.locator("[data-pc-submit='1']").first.click()
    else:
        box.press("Enter")                              # no button found next to the captcha: submit the form
    gone = 0
    for _ in range(MAX_POLLS):
        page.wait_for_timeout(POLL_MS)
        msg = _visible_message(page)
        if msg and re.search(r"invalid|incorrect|wrong|failed|not\s+match|error|expired", msg, re.I):
            print(f"[tngis] login refused: {msg!r}", flush=True)
            S["form_at"] = 0.0
            return {"status": "login_failed", "message": f"GI Viewer says: {msg}", "captcha_image_base64": _safe_captcha(page)}
        st = page.evaluate(_LOGGED_IN_JS)
        gone = gone + 1 if not (st["cap"] or st["pass"]) else 0
        if login_confirmed(st, gone, S.get("login_resp"), sent_at):
            S.update(logged_in=True, login_at=time.time(), last_used=time.time(), form_at=0.0)
            print(f"[tngis] logged in after {time.time() - sent_at:.1f} s", flush=True)
            t1 = time.time()
            _open_viewer(page)
            print(f"[tngis] map viewer ready in {time.time() - t1:.1f} s", flush=True)
            return {"status": "logged_in", **_status()}
    print("[tngis] login form still showing after 20 s", flush=True)
    return {"status": "login_failed", "message": ("The GI Viewer login did not go through: the captcha, or the mobile "
                                                  "number or password in fetcher/.env, is wrong. Type the new captcha."),
            "captcha_image_base64": _safe_captcha(page)}
