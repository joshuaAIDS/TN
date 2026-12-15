"""Andhra Pradesh portal helpers: IGRS AP SRO directory, e-Encumbrance search, and Meebhoomi links."""
import base64
import difflib
import json
import os
import re

from playwright.sync_api import TimeoutError as PWTimeout, sync_playwright

from core.browser import open_session_browser
from core.config import PLAYWRIGHT_HEADLESS
from core.errors import FetchError

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data")
SROS_FILE = os.path.join(DATA_DIR, "ap_sros.json")
EC_SEARCH_URL = "https://registration.ec.ap.gov.in/ecSearch"
SOURCE = "IGRS Andhra Pradesh – e-Encumbrance (registration.ec.ap.gov.in)"

PORTAL_LINKS = {
    "meebhoomi": "https://meebhoomi.ap.gov.in/",
    "ec_search": EC_SEARCH_URL,
    "signed_ec": "https://cardprimme.rs.ap.gov.in/PDE/ECLoginPage",
    "mv_assistance": "https://cardprimme.rs.ap.gov.in/PDE",
    "duty_calculator": "https://registration.ap.gov.in/igrs/DutyFeeCalculator/Property",
    "find_sro": "https://registration.ap.gov.in/igrs/findSRO",
}


def load_sros() -> list[str]:
    if os.path.isfile(SROS_FILE):
        with open(SROS_FILE, encoding="utf-8") as f:
            return json.load(f)
    return []


def find_sros(q: str = "", limit: int = 25, district: str = "") -> list[dict]:
    """Match AP SRO names ('TENALI(713)') against a place/mandal/district query."""
    sros = load_sros()
    items = [{"label": s, "name": re.sub(r"\(\d+\)$", "", s).strip(),
              "code": (re.search(r"\((\d+)\)$", s).group(1) if re.search(r"\((\d+)\)$", s) else "")}
             for s in sros]
    norm = lambda s: re.sub(r"[^a-z0-9]", "", (s or "").lower())
    clean = lambda s: norm(re.sub(r"\s*(?:\([^)]*\)|\bh\s*/\s*o\b.*)$", "", s or "", flags=re.I))
    q0 = norm(q)
    if not q0:
        return items[:limit]
    terms = []
    for raw in (q, district):
        for t in (norm(raw), clean(raw)):
            if t and t not in terms:
                terms.append(t)
    for term in terms:
        exact = [it for it in items if term in norm(it["name"]) or term in clean(it["name"]) or term == it["code"]]
        if exact:
            return exact[:limit]
    names = {norm(it["name"]): it for it in items}
    close = difflib.get_close_matches(q0, names.keys(), n=limit, cutoff=0.88)
    if not close and district:
        close = difflib.get_close_matches(norm(district), names.keys(), n=limit, cutoff=0.8)
    return [names[k] for k in close]


def _captcha_b64(page) -> str:
    cap = page.locator(".captchaText").first
    cap.wait_for(state="visible", timeout=15000)
    return base64.b64encode(cap.screenshot()).decode("ascii")


def ec_start(state: dict, payload: dict) -> dict:
    sro = (payload.get("sro") or "").strip()
    doc_no = str(payload.get("doc_no") or "").strip()
    year = str(payload.get("year") or "").strip()
    if not sro or not doc_no or not year.isdigit():
        raise FetchError("Select an SRO, document number, and 4-digit registration year.", 400)

    page = open_session_browser(state, lambda pw: pw.chromium.launch(headless=PLAYWRIGHT_HEADLESS),
                                ignore_https_errors=True)
    try:
        page.goto(EC_SEARCH_URL, wait_until="networkidle", timeout=30000)
        page.select_option("#typeSelectId", "DocNo")
        page.locator("input[name='docMemoNo']").fill(doc_no)
        page.locator("input[name='yearOfRegistration']").fill(year)
        page.locator("#react-select-2-input").click()
        page.locator("#react-select-2-input").fill(re.sub(r"\(\d+\)$", "", sro).strip())
        opt = page.locator("[id^='react-select-2-option']").filter(has_text=sro).first
        if not opt.count():
            opt = page.locator("[id^='react-select-2-option']").first
        if not opt.count():
            raise FetchError(f"SRO '{sro}' was not found on IGRS AP ecSearch.", 404)
        chosen = opt.inner_text().strip()
        opt.click()
        cap_b64 = _captcha_b64(page)
    except FetchError:
        raise
    except PWTimeout:
        raise FetchError("IGRS AP ecSearch timed out while loading. Try again.", 502)
    except Exception as e:
        raise FetchError(f"Could not open IGRS AP ecSearch: {e}", 502)

    state.update(sro=chosen, doc_no=doc_no, year=year)
    return {
        "status": "captcha",
        "sro": chosen,
        "captcha_image_base64": cap_b64,
        "source": SOURCE,
        "source_url": EC_SEARCH_URL,
    }


def ec_submit(state: dict, payload: dict) -> dict:
    page = state.get("page")
    if page is None:
        raise FetchError("Session expired. Start the search again.", 410)
    captcha_text = (payload.get("captcha_text") or "").strip()
    if not captcha_text:
        raise FetchError("Type the captcha shown.", 400)
    try:
        page.locator("input[name='captchaVal']").fill(captcha_text)
        page.locator("button[type='submit']").click()
        try:
            page.wait_for_load_state("networkidle", timeout=5000)
        except PWTimeout:
            pass
        page.wait_for_timeout(1500)
        body_text = page.inner_text("body")
        if re.search(r"invalid\s*captcha|captcha\s*mismatch|wrong\s*captcha", body_text, re.I):
            refresh = page.locator("img[alt='Refresh Captcha']").first
            if refresh.count():
                refresh.click()
                page.wait_for_timeout(600)
            return {
                "status": "captcha_wrong",
                "message": "IGRS AP did not accept the captcha. Type the new one.",
                "captcha_image_base64": _captcha_b64(page),
            }
        rows = page.eval_on_selector_all(
            "table tr",
            "trs => trs.map(tr => [...tr.querySelectorAll('th,td')].map(c => c.innerText.trim())).filter(r => r.length)",
        )
        return {
            "status": "done",
            "sro": state.get("sro", ""),
            "doc_no": state.get("doc_no", ""),
            "year": state.get("year", ""),
            "rows": rows,
            "summary_text": body_text[:4000],
            "source": SOURCE,
            "source_url": EC_SEARCH_URL,
        }
    except PWTimeout:
        raise FetchError("IGRS AP did not respond in time. Try again.", 502)
