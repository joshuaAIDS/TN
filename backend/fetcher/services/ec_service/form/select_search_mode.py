from playwright.sync_api import TimeoutError as PlaywrightTimeoutError

from core.errors import FetchError

from ..portal_selectors import SEARCH_MODE_RADIO


def _select_search_mode(page, search_mode: str) -> None:
    radio_selector = SEARCH_MODE_RADIO.get(search_mode)
    if not radio_selector:
        raise FetchError(
            f"Invalid search_mode '{search_mode}' - expected one of {sorted(SEARCH_MODE_RADIO)}", 400
        )
    page.locator(radio_selector).click(timeout=15000)
    # The radio reloads the whole search section; filling it before that lands loses the selections.
    try:
        page.wait_for_load_state("networkidle", timeout=15000)
    except PlaywrightTimeoutError:
        pass
