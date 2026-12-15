import json
import os

from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError

from core.errors import FetchError
from services.eservices_shared.options import _options

from ..form.wait_for_cascade import _wait_for_cascade
from ..portal.open_portal import _open_portal
from ..portal_selectors import (
    DISTRICT_SELECT, EC_LINK_TEXT, SRO_SELECT, VILLAGE_SELECT, ZONE_SELECT,
)
from .village_cache_path import _village_cache_path


def _select_and_wait(page, parent, child, value: str) -> None:
    prev = child.locator("option").count()
    parent.select_option(value)
    _wait_for_cascade(page, child, prev)


def _read_villages(page, zone_value: str, district_value: str, sro_value: str) -> list[dict]:
    _open_portal(page, "get_villages")
    try:
        page.locator("#MobileAppModal").get_by_text("×").click(timeout=3000)
    except PlaywrightTimeoutError:
        pass
    page.locator("a").filter(has_text=EC_LINK_TEXT).click()
    zone, district, sro, village = (page.locator(s) for s in (ZONE_SELECT, DISTRICT_SELECT, SRO_SELECT, VILLAGE_SELECT))
    _select_and_wait(page, zone, district, zone_value)
    _select_and_wait(page, district, sro, district_value)
    _select_and_wait(page, sro, village, sro_value)
    return [{"value": v, "label": t} for v, t in _options(village) if v and "select" not in t.lower()]


def get_villages(zone_value: str, district_value: str, sro_value: str) -> list[dict]:
    """Villages registered at one SRO, from the cache or, the first time, from the TNREGINET form."""
    cache_path = _village_cache_path(zone_value, district_value, sro_value)
    if os.path.exists(cache_path):
        with open(cache_path, "r", encoding="utf-8") as f:
            return json.load(f)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            try:
                villages = _read_villages(browser.new_context().new_page(), zone_value, district_value, sro_value)
            finally:
                browser.close()
    except FetchError:
        raise
    except Exception as e:
        raise FetchError(f"Could not load the village list from tnreginet.gov.in: {e}", 502)

    with open(cache_path, "w", encoding="utf-8") as f:
        json.dump(villages, f, ensure_ascii=False)
    return villages
