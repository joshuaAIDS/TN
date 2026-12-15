from playwright.sync_api import TimeoutError as PlaywrightTimeoutError

from core.errors import FetchError

from ..save_debug_screenshot import _save_debug_screenshot
from .select_by_code_when_ready import _select_by_code_when_ready
from .select_when_ready import _select_when_ready


def _select_field(select_locator, code: str, label: str, timeout: int = 15000) -> None:
    """Select by the harvested code; fall back to label matching when no code is given or it no longer exists."""
    if code:
        try:
            _select_by_code_when_ready(select_locator, code, timeout)
            return
        except PlaywrightTimeoutError:
            pass
    _select_when_ready(select_locator, label, timeout)


def _select_or_raise(page, selector: str, code: str, label: str, what: str) -> None:
    """_select_field, turning a missing option into a 400 that names the field and a debug screenshot."""
    try:
        _select_field(page.locator(selector), code, label)
    except PlaywrightTimeoutError:
        debug_path = _save_debug_screenshot(page, f"{what.lower().replace(' ', '_')}_not_found")
        raise FetchError(f"The tnreginet.gov.in EC form has no {what} option matching '{label}'. "
                         f"Debug screenshot: {debug_path}", 400)
