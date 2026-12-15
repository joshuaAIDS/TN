import time

from ..result.page_answer import _page_answer
from ..result.page_lines import _page_lines
from ..result.page_text import _body_text
from ..result.patterns import (
    _MARK_RESULT_LINK_JS, _NIL_RE, _POPUP_TEXT_JS, _PORTAL_MSG_RE, _TOO_MANY_RE,
)
from ..result.read_availability_popup import _read_availability_popup
from .availability_retry_response import _availability_retry_response
from .dismiss_message import _dismiss_message
from .nil_answer_response import _nil_answer_response
from .page_nil_response import _page_nil_response
from .too_many_response import _too_many_response

POLL_SECONDS = 40


def _poll_for_result(page, state: dict, alerts: list, on_dialog, before_lines: set):
    """Wait for the result link or a portal message; returns (early_response or None, found, messages)."""
    found, messages = False, []
    deadline = time.time() + POLL_SECONDS
    while time.time() < deadline:
        page.wait_for_timeout(700)
        if page.evaluate(_MARK_RESULT_LINK_JS):
            found = True
            break
        body = _body_text(page)
        kind, text = _page_answer(page, body)
        if kind == "nil":
            return _nil_answer_response(page, text), found, messages
        if kind == "captcha":
            messages = [text]
            break
        popups = page.evaluate(_POPUP_TEXT_JS)
        too_many = [t for t in alerts + popups if _TOO_MANY_RE.search(t)]
        if too_many:
            return _too_many_response(page, on_dialog, too_many[0]), found, messages
        avail = _read_availability_popup(page, body)
        if avail:
            s0, e0 = state.get("ec_dates") or avail
            if s0 >= avail[0] and e0 <= avail[1]:
                continue                    # dates already inside the range: the box was only information
            return _availability_retry_response(page, state, on_dialog, avail, s0, e0), found, messages
        new_lines = [l for l in _page_lines(page, body) if l not in before_lines]
        nil = [l for l in new_lines if _NIL_RE.search(l)]
        if nil:
            return _page_nil_response(page, on_dialog, nil[0]), found, messages
        popup_texts = popups + [l for l in new_lines if _PORTAL_MSG_RE.search(l)]
        if alerts or popup_texts:
            messages = alerts + popup_texts
            if _dismiss_message(page):      # the message was only "EC ready"
                found = True
            break
    return None, found, messages
