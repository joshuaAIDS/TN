"""wait_for_options: wait until a dropdown has real options."""
import time

from core.errors import FetchError

from .constants import OPTIONS_TIMEOUT_MS
from .diag_summary import diag_summary
from .rate_limited import rate_limited
from .rate_state import RATE_LIMIT_MSG
from .save_debug import save_debug


_COUNT_JS = """(el) => Array.from(el.options).filter(o => o.value && o.value !== '0' && !/select/i.test(o.text)).length"""


def wait_for_options(page, select_locator, what: str, timeout_ms: int = OPTIONS_TIMEOUT_MS) -> None:
    """Wait until the dropdown has real options, opening it now and then and reloading once if districts stay empty."""
    start = time.time()
    reloaded = False
    last_nudge = 0.0
    while (time.time() - start) * 1000 < timeout_ms:
        try:
            if select_locator.evaluate(_COUNT_JS) > 0:
                if (time.time() - start) > 1:
                    print(f"[eservices] {what} list ready after {time.time() - start:.1f}s", flush=True)
                return
        except Exception:
            pass
        if rate_limited(page):
            raise FetchError(RATE_LIMIT_MSG, 503)
        now = time.time()
        if now - last_nudge > 5:
            last_nudge = now
            try:   # some portal lists fill only when opened
                select_locator.click(timeout=2000)
                page.keyboard.press("Escape")
            except Exception:
                pass
        if what == "district" and not reloaded and now - start > 25:
            reloaded = True
            print("[eservices] district list still empty after 25s - reloading the form once", flush=True)
            try:
                page.reload(timeout=60000)
            except Exception:
                pass
        page.wait_for_timeout(700)

    pages = []
    try:
        pages = page.page.context.pages if hasattr(page, "page") else page.context.pages
    except Exception:
        pass
    shot = save_debug(pages, f"no_{what}_list")
    seen = diag_summary(page)
    print(f"[eservices] {what} list empty. browser log: {seen or 'nothing unusual'}", flush=True)
    raise FetchError(f"eservices.tn.gov.in did not fill the {what} list within {timeout_ms // 1000} s. "
                     f"Browser saw: {seen or 'no errors'}. Debug: {shot}", 504)
