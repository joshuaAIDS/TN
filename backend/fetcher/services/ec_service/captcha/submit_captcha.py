from core.errors import FetchError

from ..form.ensure_dates import _ensure_dates
from ..form.wait_not_busy import _wait_not_busy
from ..portal_selectors import CAPTCHA_INPUT, SEARCH_BUTTON
from ..result.page_lines import _page_lines
from .detach_dialog import _detach_dialog
from .dialog_handler import _make_dialog_handler
from .finish_with_pdf import _finish_with_pdf
from .poll_for_result import _poll_for_result
from .stuck_response import _stuck_response


def submit_captcha(state: dict, sid: str, captcha_text: str) -> dict:
    page = state["page"]
    context = state["context"]

    try:
        _wait_not_busy(page)
        if state.get("ec_dates"):
            try:
                _ensure_dates(page, *state["ec_dates"])
            except Exception as e:
                print(f"[ec] date check skipped: {e}", flush=True)

        alerts = []
        on_dialog = _make_dialog_handler(alerts)
        page.on("dialog", on_dialog)

        before_lines = set(_page_lines(page))
        page.locator(CAPTCHA_INPUT).fill(captcha_text)
        page.locator(SEARCH_BUTTON).click()

        early_response, found, messages = _poll_for_result(page, state, alerts, on_dialog, before_lines)
        if early_response is not None:
            return early_response
        _detach_dialog(page, on_dialog)

        if not found:
            return _stuck_response(page, messages)

        return _finish_with_pdf(page, context, sid)
    except FetchError:
        raise
    except Exception as e:
        raise FetchError(f"tnreginet.gov.in: the EC search failed after the captcha was submitted: {e}", 500)
