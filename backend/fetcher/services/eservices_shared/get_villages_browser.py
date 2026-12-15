"""_get_villages_browser: fetch the village list by driving the form in a browser."""
import json

from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError

from core.config import ESERVICES_IGNORE_TLS, PLAYWRIGHT_HEADLESS
from core.errors import FetchError

from .be_gentle import be_gentle
from .choose_option import choose_option
from .constants import DISTRICT_SELECT, ESERVICES_URL, TALUK_SELECT, VILLAGE_SELECT
from .get_hierarchy import get_hierarchy
from .open_form import open_form
from .options import _options
from .save_debug import save_debug
from .wait_for_options import wait_for_options


def _read_villages(context, link_text: str, district: tuple[str, str], taluk: tuple[str, str]) -> list[dict]:
    page = context.new_page()
    page.goto(ESERVICES_URL, timeout=60000)
    form = open_form(context, page, link_text, allow_frame=True)
    district_select, taluk_select, village_select = (form.locator(s) for s in
                                                     (DISTRICT_SELECT, TALUK_SELECT, VILLAGE_SELECT))
    wait_for_options(form, district_select, "district")
    choose_option(district_select, *district, "District")
    wait_for_options(form, taluk_select, "taluk")
    choose_option(taluk_select, *taluk, "Taluk")
    wait_for_options(form, village_select, "village")
    form.wait_for_timeout(800)
    return [{"value": v, "label": t} for v, t in _options(village_select) if v and "select" not in t.lower()]


def _get_villages_browser(link_text: str, district_value: str, taluk_value: str, cache_path: str) -> list[dict]:
    h = get_hierarchy().get(district_value, {})
    district = (district_value, h.get("label", ""))
    taluk = (taluk_value, h.get("taluks", {}).get(taluk_value, {}).get("label", ""))
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=PLAYWRIGHT_HEADLESS)
            try:
                context = browser.new_context(ignore_https_errors=ESERVICES_IGNORE_TLS)
                be_gentle(context)
                try:
                    villages = _read_villages(context, link_text, district, taluk)
                except FetchError as e:
                    raise FetchError(f"{e} · Debug: {save_debug(context.pages, 'eservices_villages')}", e.status_code)
                except PlaywrightTimeoutError as e:
                    shot = save_debug(context.pages, "eservices_villages")
                    raise FetchError(f"eservices.tn.gov.in was too slow to list the villages: "
                                     f"{str(e).splitlines()[0]} · Debug: {shot}", 504)
            finally:
                browser.close()
    except FetchError:
        raise
    except Exception as e:
        raise FetchError(f"Could not load the village list from eservices.tn.gov.in: {e}", 502)

    if not villages:
        raise FetchError("eservices.tn.gov.in returned an empty village list. Try again.", 502)
    with open(cache_path, "w", encoding="utf-8") as f:
        json.dump(villages, f, ensure_ascii=False)
    return villages
