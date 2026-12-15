import re

from playwright.sync_api import TimeoutError as PWTimeout


def _wait_text(page, text, timeout=15000):
    try:
        page.get_by_text(re.compile(re.escape(text), re.I)).first.wait_for(state="visible", timeout=timeout)
        return True
    except PWTimeout:
        return False
