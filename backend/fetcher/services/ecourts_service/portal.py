"""Drives the eCourts district-court Case Status page (Party Name tab) in Playwright.

Selectors and AJAX endpoints as seen live on 27 Nov 2026: state -> casestatus/fillDistrict,
district -> casestatus/fillcomplex, complex -> casestatus/set_data (stores the complex in the
portal session), Party Name tab -> casestatus/getCaptcha, Go -> casestatus/submitPartyName.
The portal's own script replaces the captcha after every Go, so each search needs a new one.
"""
import base64
import json

from playwright.sync_api import TimeoutError as PlaywrightTimeoutError

from core.browser import open_session_browser
from core.config import PLAYWRIGHT_HEADLESS
from core.errors import FetchError

from .districts import STATE_CODE, parse_complex

PORTAL_URL = "https://services.ecourts.gov.in/ecourtindia_v6/?p=casestatus/index"
SOURCE = "eCourts Services, district and taluk courts (services.ecourts.gov.in)"

STATE_SELECT = "#sess_state_code"
DISTRICT_SELECT = "#sess_dist_code"
COMPLEX_SELECT = "#court_complex_code"
PARTY_TAB = "#partyname-tabMenu"
NAME_INPUT = "#petres_name"
YEAR_INPUT = "#rgyearP"
STATUS_RADIOS = {"Pending": "#radP", "Disposed": "#radD", "Both": "#radB"}
CAPTCHA_INPUT = "#fcaptcha_code"
CAPTCHA_IMAGE = "#div_captcha_party #captcha_image"
GO_BUTTON = "button[onclick*='submit_party_name']"
RESULTS = "#res_party"

_OPTIONS_JS = "s => [...document.querySelector(s).options].filter(o => o.value && o.value !== '0').map(o => [o.value, o.text.trim()])"
_SCRIPTS_READY_JS = ("() => ['fillDistrict', 'fillCourtComplex', 'validateStateDistCourt', 'submit_party_name']"
                     ".every(f => typeof window[f] === 'function') && document.readyState === 'complete'")
_IMAGE_READY_JS = "s => { const i = document.querySelector(s); return !!i && i.complete && i.naturalWidth > 0; }"


def _ajax(name: str):
    return lambda response: f"p=casestatus/{name}" in response.url


def open_portal(state: dict):
    page = open_session_browser(state, lambda pw: pw.chromium.launch(headless=PLAYWRIGHT_HEADLESS))
    try:
        page.goto(PORTAL_URL, timeout=60000)
        page.locator(STATE_SELECT).wait_for(state="attached", timeout=20000)
        # The selects call the portal's script functions; a choice made before they load does nothing.
        page.wait_for_function(_SCRIPTS_READY_JS, timeout=30000)
    except PlaywrightTimeoutError:
        # The portal answers "Search Page not Found" instead of the form when it limits a connection.
        raise FetchError("eCourts did not show the case status page. It may be limiting requests from this "
                         "connection; try again later.", 502)
    return page


def select_district(page, district_code: str, state_code: str = STATE_CODE) -> list:
    """Chooses the state and the district; returns the district's court complexes."""
    try:
        with page.expect_response(_ajax("fillDistrict"), timeout=30000):
            page.select_option(STATE_SELECT, state_code)
        page.wait_for_function(f"document.querySelector('{DISTRICT_SELECT}').options.length > 1", timeout=15000)
        with page.expect_response(_ajax("fillcomplex"), timeout=30000):
            page.select_option(DISTRICT_SELECT, district_code)
        page.wait_for_function(f"document.querySelector('{COMPLEX_SELECT}').options.length > 1", timeout=15000)
    except PlaywrightTimeoutError:
        raise FetchError("eCourts did not list the court complexes of this district in time. Try again.", 502)
    return [parse_complex(value, name) for value, name in page.evaluate(_OPTIONS_JS, COMPLEX_SELECT)]


def open_party_form(page, complex_value: str) -> str:
    """Chooses the court complex (if not chosen yet), opens the Party Name tab, returns its captcha."""
    try:
        if page.locator(COMPLEX_SELECT).input_value() != complex_value:
            with page.expect_response(_ajax("set_data"), timeout=30000):
                page.select_option(COMPLEX_SELECT, complex_value)
        with page.expect_response(_ajax("getCaptcha"), timeout=30000):
            page.locator(PARTY_TAB).click()
        page.locator(NAME_INPUT).wait_for(state="visible", timeout=15000)
    except PlaywrightTimeoutError:
        raise FetchError("eCourts did not open the party name search in time. Try again.", 502)
    return captcha_b64(page)


def captcha_b64(page) -> str:
    try:
        page.wait_for_function(_IMAGE_READY_JS, arg=CAPTCHA_IMAGE, timeout=15000)
        return base64.b64encode(page.locator(CAPTCHA_IMAGE).screenshot()).decode("ascii")
    except PlaywrightTimeoutError:
        raise FetchError("eCourts did not show a captcha image. Ask for a new captcha.", 502)


def submit_party(page, name: str, year: str, case_status: str, captcha_text: str) -> dict:
    """Types the search and the person's captcha, presses Go and returns the portal's JSON answer
    ({status: 1, party_data: html} or {status: 0} for a captcha it did not accept)."""
    try:
        page.locator(NAME_INPUT).fill(name)
        page.locator(YEAR_INPUT).fill(year)
        page.locator(STATUS_RADIOS[case_status]).check()
        page.locator(CAPTCHA_INPUT).fill(captcha_text)
        with page.expect_response(_ajax("submitPartyName"), timeout=60000) as answer:
            page.locator(GO_BUTTON).click()
        body = answer.value.text()
    except PlaywrightTimeoutError:
        raise FetchError("eCourts did not answer the search in time. Ask for a new captcha and try again.", 502)
    try:
        obj = json.loads(body)
    except ValueError:
        raise FetchError("eCourts sent an answer that is not a search result. Try again later.", 502)
    page.wait_for_timeout(300)        # the portal swaps in the next captcha from the same answer
    return obj if isinstance(obj, dict) else {}


def read_history_html(page, cnr: str) -> str:
    """Opens one case's history from the result list (the portal's View link) and returns its HTML,
    or "" when the portal does not answer."""
    link = page.locator(f"{RESULTS} a[onclick*='{cnr}']").first
    if not cnr or not link.count():
        return ""
    try:
        with page.expect_response(lambda r: "viewHistory" in r.url, timeout=20000) as answer:
            link.dispatch_event("click")
        body = answer.value.text()
    except PlaywrightTimeoutError:
        return ""
    try:
        obj = json.loads(body)
    except ValueError:
        return body
    if isinstance(obj, dict):
        return max((v for v in obj.values() if isinstance(v, str)), key=len, default="")
    return ""
