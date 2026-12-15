from playwright.sync_api import TimeoutError as PlaywrightTimeoutError

from ..portal_selectors import OK_BUTTON_TEXT
from ..result.patterns import _MARK_RESULT_LINK_JS


def _dismiss_message(page) -> bool:
    """Press OK on a portal message box; True when the result link is there after all."""
    try:
        page.get_by_role("button", name=OK_BUTTON_TEXT).click(timeout=2000)
    except PlaywrightTimeoutError:
        pass
    page.wait_for_timeout(1000)
    return bool(page.evaluate(_MARK_RESULT_LINK_JS))
