"""open_form: click an eservices entry link and find the #districtCode form."""
import time

from playwright.sync_api import TimeoutError as PlaywrightTimeoutError

from core.errors import FetchError

from .constants import DISTRICT_SELECT, FORM_TIMEOUT_MS
from .save_debug import save_debug


def open_form(context, page, link_text: str, allow_frame: bool = False):
    """Click an eservices entry link and return the page, new tab or (with allow_frame) frame holding the form."""
    link = page.get_by_role("link", name=link_text).first
    try:
        link.wait_for(state="visible", timeout=FORM_TIMEOUT_MS)
    except PlaywrightTimeoutError:
        raise FetchError(f"eservices.tn.gov.in loaded without the link '{link_text}'; the portal may be down "
                         f"or changed. Debug: {save_debug(context.pages, 'eservices_nolink')}", 502)
    before = len(context.pages)
    link.click()
    deadline = time.time() + FORM_TIMEOUT_MS / 1000
    while time.time() < deadline:
        pages = list(context.pages)
        candidates = pages[before:][::-1] + [page]
        for p in candidates:
            try:
                if p.locator(DISTRICT_SELECT).count():
                    p.locator(DISTRICT_SELECT).wait_for(state="attached", timeout=5000)
                    return p
                if allow_frame:
                    for fr in p.frames:
                        if fr is not p.main_frame and fr.locator(DISTRICT_SELECT).count():
                            return fr
            except Exception:
                continue
        time.sleep(0.5)
    raise FetchError(f"The eservices.tn.gov.in form did not open after clicking '{link_text}'; the portal may be "
                     f"slow or changed. Debug: {save_debug(context.pages, 'eservices_noform')}", 502)
