"""The eCourts party-name search, one step per request (each runs in the session's browser thread).

  start(district, taluk, parties) -> court complexes, the captcha for the suggested complex, and the
                                     word to search for each land-record party
  new_captcha(complex)            -> captcha for another (or the same) complex
  search(name, year, status, captcha, parties) -> cases with a match level per case + the next captcha

The person types every captcha. One Go on the portal is one search: one name, one registration year
(the portal requires it), one court complex.
"""
import os
import re
import time
from datetime import date, datetime, timezone

from core.errors import FetchError

from . import portal
from .districts import STATE_CODE, find_district_in_state, suggest_complex
from .matching import LEVELS, best_match, search_term
from .results import parse_history, parse_party_list

MAX_SEARCHES_PER_SESSION = 10
MAX_CASES = 200
MAX_HISTORY_READS = 3
CONFIDENT = ("high", "medium")
DEBUG_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "debug")


def start(state: dict, payload: dict) -> dict:
    st_hint = payload.get("state") or os.environ.get("PLOTCHOICE_STATE", "")
    state_code, code, district = find_district_in_state(payload.get("district", ""), st_hint)
    if not code:
        raise FetchError(f"{payload.get('district') or 'This district'} is not in the eCourts list of "
                         "supported districts.", 400)
    page = portal.open_portal(state)
    complexes = (portal.select_district(page, code) if state_code == STATE_CODE
                 else portal.select_district(page, code, state_code=state_code))
    if not complexes:
        raise FetchError(f"eCourts lists no court complex for {district}.", 502)
    state.update(district=district, complexes={c["value"]: c for c in complexes}, searches=0)
    suggested = suggest_complex(complexes, payload.get("taluk", ""), district)
    parties = [{**p, "search_term": search_term(p.get("name", ""))} for p in payload.get("parties") or []]
    return {"status": "captcha", "district": district, "complexes": complexes, "complex": suggested,
            "parties": parties,
            "captcha_image_base64": _open_complex(state, suggested),
            "source": portal.SOURCE, "source_url": portal.PORTAL_URL}


def new_captcha(state: dict, complex_value: str) -> dict:
    return {"status": "captcha", "complex": complex_value,
            "captcha_image_base64": _open_complex(state, complex_value)}


def _open_complex(state: dict, complex_value: str) -> str:
    cx = state.get("complexes", {}).get(complex_value)
    if not cx:
        raise FetchError("Choose a court complex from the list.", 400)
    if cx["needs_establishment"]:
        raise FetchError(f"{cx['name']} asks for one court establishment at a time, which this search does "
                         "not support yet. Choose another complex or search on the portal.", 400)
    captcha = portal.open_party_form(state["page"], complex_value)
    state["complex"] = cx
    return captcha


def check_request(payload: dict) -> tuple:
    """(name, year, status, captcha) or FetchError 400. The portal takes letters and spaces only,
    at least 3, and one 4-digit registration year."""
    name = " ".join(re.sub(r"[^A-Za-z ]", " ", payload.get("party_name") or "").split())
    if len(name.replace(" ", "")) < 3:
        raise FetchError("Type at least 3 letters of the party name (English letters).", 400)
    year = str(payload.get("year") or "").strip()
    if not (year.isdigit() and 1950 <= int(year) <= date.today().year):
        raise FetchError(f"Type a registration year between 1950 and {date.today().year}.", 400)
    status = payload.get("case_status") or "Pending"
    if status not in portal.STATUS_RADIOS:
        raise FetchError("Case status must be Pending, Disposed or Both.", 400)
    captcha = (payload.get("captcha_text") or "").strip()
    if not captcha:
        raise FetchError("Type the captcha shown.", 400)
    return name, year, status, captcha


def search(state: dict, payload: dict) -> dict:
    name, year, status, captcha = check_request(payload)
    cx = state.get("complex")
    if not cx or payload.get("complex") != cx["value"]:
        raise FetchError("Ask for a captcha for this court complex first.", 409)
    if state.get("searches", 0) >= MAX_SEARCHES_PER_SESSION:
        raise FetchError(f"{MAX_SEARCHES_PER_SESSION} searches were made in this session. Close and start again.", 429)
    page = state["page"]
    answer = portal.submit_party(page, name, year, status, captcha)
    if answer.get("status") != 1:
        if answer.get("status") == 0:
            return {"status": "captcha_wrong", "message": "eCourts did not accept the captcha. Type the new one.",
                    "captcha_image_base64": portal.captcha_b64(page)}
        raise FetchError("eCourts did not return a result for this search. Try again later.", 502)
    state["searches"] = state.get("searches", 0) + 1
    fetched_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    cases = _scored_cases(_read_list(answer.get("party_data") or ""), _parties(payload, name), status)
    read = _add_history(page, cases)
    # Reading a case history replaces the search form, so reopen it (which also brings a new captcha).
    captcha_next = portal.open_party_form(page, cx["value"]) if read else portal.captcha_b64(page)
    return {"status": "done", "captcha_image_base64": captcha_next,
            "search": {"source": portal.SOURCE, "source_url": portal.PORTAL_URL, "fetched_at": fetched_at,
                       "state": "Tamil Nadu", "district": state["district"], "complex": cx["name"],
                       "complex_value": cx["value"], "party_name": name, "year": year, "case_status": status,
                       "verdict": verdict(cases), "counts": _counts(cases),
                       "cases": cases[:MAX_CASES], "truncated": len(cases) > MAX_CASES}}


def _read_list(html: str) -> list:
    try:
        return parse_party_list(html)
    except FetchError as e:
        os.makedirs(DEBUG_DIR, exist_ok=True)
        path = os.path.join(DEBUG_DIR, f"ecourts_answer_{int(time.time())}.html")
        with open(path, "w", encoding="utf-8") as f:
            f.write(html)
        raise FetchError(f"{e} (answer saved to {path})", e.status_code)


def _parties(payload: dict, name: str) -> list:
    parties = [p for p in payload.get("parties") or [] if (p.get("name") or "").strip()]
    return parties or [{"name": name, "source": "Name searched"}]


def _scored_cases(cases: list, parties: list, searched_status: str) -> list:
    status = searched_status if searched_status != "Both" else ""
    scored = [{**c, "status": status, "next_hearing": "", "match": best_match(parties, c["petitioner"], c["respondent"])}
              for c in cases]
    return sorted(scored, key=lambda c: -LEVELS.index(c["match"]["level"]))


def _add_history(page, cases: list) -> bool:
    """Status and next hearing date from the case history of the strongest matches. True if any was opened."""
    targets = [c for c in cases if c["match"]["level"] in CONFIDENT and c["cnr"]][:MAX_HISTORY_READS]
    for case in targets:
        history = parse_history(portal.read_history_html(page, case["cnr"]))
        case["history"] = history
        case["next_hearing"] = history.get("next_hearing", "")
        if history.get("decision_date") or history.get("disposal"):
            case["status"] = "Disposed"
        elif history.get("next_hearing"):
            case["status"] = "Pending"
    return bool(targets)


def verdict(cases: list) -> str:
    """'pending_case' (a pending case names a party), 'possible_match' (a namesake, or a match whose
    status is disposed or unknown: needs confirmation) or 'no_match'."""
    if any(c["match"]["level"] in CONFIDENT and c.get("status") == "Pending" for c in cases):
        return "pending_case"
    if any(c["match"]["level"] != "none" for c in cases):
        return "possible_match"
    return "no_match"


def _counts(cases: list) -> dict:
    counts = dict.fromkeys(LEVELS, 0)
    for c in cases:
        counts[c["match"]["level"]] += 1
    return {"cases": len(cases), **counts}
