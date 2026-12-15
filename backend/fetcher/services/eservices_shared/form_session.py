"""Open an eservices.tn.gov.in form in a session browser and keep the portal's pop-up messages."""
import re
from typing import Callable

from core.browser import open_session_browser
from core.config import ESERVICES_IGNORE_TLS, PLAYWRIGHT_HEADLESS
from core.errors import FetchError

from .be_gentle import be_gentle
from .browser import launch_browser
from .constants import ESERVICES_URL
from .open_form import open_form
from .send_otp import send_otp

OTP_CONFIRMED_RE = re.compile(r"verified|success", re.I)


def dialog_recorder(dialogs: list, tag: str) -> Callable:
    """A 'dialog' handler that keeps the portal's alert text and dismisses the alert."""
    def on_dialog(dialog) -> None:
        try:
            dialogs.append(dialog.message)
            print(f"[{tag}] portal dialog: {dialog.message!r}", flush=True)
        finally:
            dialog.dismiss()
    return on_dialog


def open_eservices_form(state: dict, link_text: str, tag: str, on_response: Callable | None = None):
    """Launch the session browser, open the eservices form behind link_text and return its page."""
    open_session_browser(state, lambda pw: launch_browser(pw, PLAYWRIGHT_HEADLESS),
                         ignore_https_errors=ESERVICES_IGNORE_TLS)
    context, page = state["context"], state["page"]
    be_gentle(context)
    if on_response is not None:
        context.on("response", on_response)
    on_dialog = dialog_recorder(state.setdefault("dialogs", []), tag)
    page.on("dialog", on_dialog)
    page.goto(ESERVICES_URL, timeout=60000)
    form = open_form(context, page, link_text)
    if form is not page:
        form.on("dialog", on_dialog)
    state["page"] = form
    return form


def request_otp(state: dict, mobile_no: str) -> dict:
    """Press Get OTP on the open form; the step behind each flow's /send-otp route."""
    try:
        note = send_otp(state["page"], mobile_no, state.setdefault("dialogs", []))
    except FetchError:
        raise
    except Exception as e:
        raise FetchError(f"eservices.tn.gov.in: could not request the OTP: {e}", 500)
    return {"status": "otp_sent", **note}


def confirm_otp(page, otp_text: str, dialogs: list) -> str:
    """Type the OTP, press Confirm OTP and return the portal's reply ('' when it says nothing in ~10 s)."""
    page.get_by_role("textbox", name="OTP(6 digit)").fill(otp_text)
    seen = len(dialogs)
    page.get_by_role("button", name="Confirm OTP").click()
    for _ in range(20):
        page.wait_for_timeout(500)
        if len(dialogs) > seen:
            return dialogs[-1]
    return ""
