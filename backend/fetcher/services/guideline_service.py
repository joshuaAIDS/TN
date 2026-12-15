"""Guideline value from tnreginet.gov.in (Registration Department); no captcha or login.

The "Survey Number" tab takes #districtList, #SROList, #villageList and #surveyName and answers with a
table headed "Guideline Value": [Sl, Survey/Sub-div, value (British units), value (metric),
classification, effective from]. District, SRO and village are the Registration Department's names,
from the EC step when it ran, else from the EC village index.
The search runs with plain HTTP requests (guideline_http.py, cached); this browser flow is the fallback.
"""
import difflib
import os
import re

from playwright.sync_api import TimeoutError as PWTimeout, sync_playwright

from core.config import PLAYWRIGHT_HEADLESS
from core.errors import FetchError
from services import ec_service, eservices_shared, guideline_http

GV_URL = f"{ec_service.TNREGINET_ORIGIN}/{guideline_http.HOME_PATH}"
# Sale deed: stamp duty on the higher of sale price and guideline value. The registration fee was cut from 4% to 2%
# in April 2023 (some websites still show 4%). These defaults must match frontend/src/tools/data/saleDeed.json
# (checked by tests/test_shared_rates.py); set STAMP_DUTY_PCT / REG_FEE_PCT in .env to change both the land report
# and the Tools calculator, which reads them from GET /api/guideline/rates.
DEFAULT_STAMP_DUTY_PCT, DEFAULT_REG_FEE_PCT = 7.0, 2.0
RATES_CHECKED = "November 2026"
STAMP_DUTY_PCT = float(os.environ.get("STAMP_DUTY_PCT", DEFAULT_STAMP_DUTY_PCT))
REG_FEE_PCT = float(os.environ.get("REG_FEE_PCT", DEFAULT_REG_FEE_PCT))
SOURCE = "Registration Department – tnreginet.gov.in (Guideline Value)"
RATES_SOURCE = "TNREGINET (tnreginet.gov.in) stamp duty and registration fee details"

AP_STAMP_DUTY_PCT, AP_REG_FEE_PCT = 6.5, 1.0
AP_RATES_CHECKED = "December 2026"
AP_RATES_SOURCE = "IGRS AP (registration.ap.gov.in) sale deed: 5% stamp duty + 1.5% transfer duty + 1% registration fee"


def rates(state: str | None = None) -> dict:
    """The sale-deed rates this fetcher uses, for the Tools calculator."""
    st = (state or os.environ.get("PLOTCHOICE_STATE", "")).strip().upper()
    if st == "AP":
        custom = "AP_STAMP_DUTY_PCT" in os.environ or "AP_REG_FEE_PCT" in os.environ
        sd = float(os.environ["AP_STAMP_DUTY_PCT"]) if "AP_STAMP_DUTY_PCT" in os.environ else AP_STAMP_DUTY_PCT
        rf = float(os.environ["AP_REG_FEE_PCT"]) if "AP_REG_FEE_PCT" in os.environ else AP_REG_FEE_PCT
        return {"stamp_duty_pct": sd, "reg_fee_pct": rf,
                "checked": "set in the fetcher's settings" if custom else AP_RATES_CHECKED,
                "source": "AP_STAMP_DUTY_PCT / AP_REG_FEE_PCT" if custom else AP_RATES_SOURCE}
    custom = (STAMP_DUTY_PCT, REG_FEE_PCT) != (DEFAULT_STAMP_DUTY_PCT, DEFAULT_REG_FEE_PCT)
    return {"stamp_duty_pct": STAMP_DUTY_PCT, "reg_fee_pct": REG_FEE_PCT,
            "checked": "set in the fetcher's settings" if custom else RATES_CHECKED,
            "source": "STAMP_DUTY_PCT / REG_FEE_PCT" if custom else RATES_SOURCE}
SUBMIT_RE = re.compile("Submit", re.I)
HEADING_RE = re.compile("Guideline Value", re.I)


def _norm(s: str) -> str:
    return re.sub(r"\s+", "", s).upper()


def _pick(select, wanted, what):
    """Select the option whose text matches `wanted`, else contains it, else is the closest spelling."""
    select.locator("option").nth(1).wait_for(state="attached", timeout=20000)
    opts = [(v, t) for v, t in eservices_shared._options(select) if v and not re.search(r"select", t, re.I)]
    w = re.sub(r"\s+", " ", wanted or "").strip().lower()
    hit = next((t for _, t in opts if t.lower() == w), None) or next((t for _, t in opts if w and w in t.lower()), None)
    if not hit:
        keys = {eservices_shared._name_key(t): t for _, t in opts}
        close = difflib.get_close_matches(eservices_shared._name_key(wanted), list(keys), n=1, cutoff=0.8)
        hit = keys[close[0]] if close else None
    if not hit:
        raise FetchError(f"The tnreginet.gov.in guideline value {what} list has no '{wanted}'. It shows: "
                         f"{', '.join(t for _, t in opts[:12])}…", 400)
    select.select_option(label=hit)
    return hit


def _place(payload):
    """Registration district / SRO / village names for this plot."""
    if payload.get("reg_district") and payload.get("sro") and payload.get("reg_village"):
        return payload["reg_district"], payload["sro"], payload["reg_village"]
    try:
        r = ec_service.find_village(payload.get("village", ""), payload.get("district", ""))
    except FetchError:
        r = {"matches": []}
    ms = [m for m in r.get("matches", []) if m.get("in_hint_district")] or r.get("matches", [])
    if not ms or ms[0]["score"] < 0.9:
        raise FetchError("The Sub-Registrar office for this village is not known. Fetch the EC for this plot "
                         "first, which selects the office, then try again.", 400)
    m = ms[0]
    return m["district"], m["sro"], m["village"]


def _read_rows(table) -> list[dict]:
    rows = []
    for tr in table.locator("tbody tr").all():
        cells = [c.strip() for c in tr.locator("td").all_inner_texts()]
        if len(cells) >= 4:
            rows.append({"survey": cells[1], "value_british": cells[2], "value_metric": cells[3],
                         "classification": cells[4] if len(cells) > 4 else "",
                         "effective_from": cells[5] if len(cells) > 5 else ""})
    return rows


def _answer(payload: dict, survey: str, got, head, rows, via: str, cached: bool = False) -> dict:
    """the reply for a search that found `rows` (possibly none) in place `got` (district, SRO, village)"""
    place = {"reg_district": got[0], "sro": got[1], "reg_village": got[2]}
    common = {"place": place, "via": via, "cached": cached}
    if not rows:
        return {"status": "none", "message": f"tnreginet.gov.in lists no guideline value for survey {survey} in {got[2]}.",
                **common}
    sub = str(payload.get("sub_division") or "").strip().upper()
    wanted = (f"{survey.upper()}/{sub}", f"{survey.upper()}-{sub}")
    exact = [r for r in rows if sub and sub != "-" and _norm(r["survey"]) in wanted]
    same = [r for r in rows if _norm(r["survey"]).split("/")[0].split("-")[0] == survey.upper()]
    best = (exact or same or rows)[:1]
    print(f"[guideline] {len(rows)} row(s) via {via}{' (cached)' if cached else ''}; "
          f"picked {best[0]['survey'] if best else '-'}", flush=True)
    return {"status": "success", "rows": rows[:40], "best": best[0] if best else None,
            "exact_subdiv": bool(exact), "header": head, **common,
            "stamp_duty_pct": STAMP_DUTY_PCT, "reg_fee_pct": REG_FEE_PCT, "source": SOURCE}


def lookup(payload: dict) -> dict:
    """Plain HTTP first (about 2 s, cached); the browser only if that fails for a reason other than the input, or for
    a survey number that is not all digits (the HTTP search takes digits only). GUIDELINE_MODE=http or browser forces
    one way."""
    survey = str(payload.get("survey_no") or "").strip()
    if not survey:
        raise FetchError("survey_no is required", 400)
    reg_district, sro, reg_village = _place(payload)
    print(f"[guideline] {reg_district} / {sro} / {reg_village} survey {survey!r}", flush=True)
    mode = os.environ.get("GUIDELINE_MODE", "auto").strip().lower()
    if mode != "browser" and (mode == "http" or guideline_http.SURVEY_RE.match(survey)):
        try:
            r = guideline_http.search(ec_service.TNREGINET_ORIGIN, reg_district, sro, reg_village, survey)
            return _answer(payload, survey, r["place"], r["header"], r["rows"], "http", r["cached"])
        except FetchError as e:
            if mode == "http" or e.status_code == 400:   # a name or survey the portal does not have: a browser won't help
                raise
            print(f"[guideline] plain HTTP failed ({e}); trying the browser", flush=True)
    return _lookup_browser(payload, survey, reg_district, sro, reg_village)


def _lookup_browser(payload: dict, survey: str, reg_district: str, sro: str, reg_village: str) -> dict:
    with sync_playwright() as pw:
        browser = eservices_shared.launch_browser(pw, PLAYWRIGHT_HEADLESS)
        try:
            page = browser.new_context().new_page()
            page.goto(GV_URL, timeout=90000)
            try:
                page.locator("#MobileAppModal").get_by_text("×").click(timeout=4000)
            except PWTimeout:
                pass
            try:
                page.get_by_text("Survey Number", exact=True).first.click(timeout=15000)
            except PWTimeout:
                raise FetchError(f"The tnreginet.gov.in guideline value page did not show the 'Survey Number' search. "
                                 f"Debug: {eservices_shared.save_debug([page], 'guideline_no_form')}", 502)
            page.wait_for_timeout(500)
            got = (_pick(page.locator("#districtList"), reg_district, "district"),
                   _pick(page.locator("#SROList"), sro, "SRO"),
                   _pick(page.locator("#villageList"), reg_village, "village"))
            page.locator("#surveyName").fill(survey)
            page.locator("#docTypeForm").get_by_role("button", name=SUBMIT_RE).click()
            table = page.locator("table").filter(has_text=HEADING_RE).first
            try:
                table.wait_for(state="visible", timeout=20000)
            except PWTimeout:
                return _answer(payload, survey, got, [], [], "browser")
            head = [c.strip() for c in table.locator("thead th, tr:first-child th").all_inner_texts()]
            rows = _read_rows(table)
        finally:
            browser.close()
    return _answer(payload, survey, got, head, rows, "browser")
