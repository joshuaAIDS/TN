"""TSLR extract (Town Survey Land Register) from eservices.tn.gov.in, for urban land.

The form is a chain of dropdowns: District, Taluk, Town (#villageCode), Ward (#wardNo), Block (#blockCode),
town survey number (#surveyNo) and sub-division (#subdivNo). The map does not know ward and block, so when a
value is missing or not listed the step returns {"status": "choose", "field", "options"} and /choose carries on
from the same open form. OTP and result reading reuse view_patta_service.
"""
import re

from core.errors import FetchError
from services import a_register_service, eservices_shared, uploads, view_patta_service

TSLR_LINK_TEXT = "TSLR Extract"

# (payload key, selector, what to call it, code key used only for district / taluk)
CHAIN = (
    ("district", "#districtCode", "District", "district_code"),
    ("taluk", "#talukCode", "Taluk", "taluk_code"),
    ("town", "#villageCode", "Town", ""),           # map village codes are rural codes, never town codes
    ("ward_no", "#wardNo", "Ward", ""),
    ("block_no", "#blockCode", "Block", ""),
    ("survey_no", "#surveyNo", "Town survey number", ""),
    ("subdiv_no", "#subdivNo", "Sub-division", ""),
)


def _real_options(loc) -> list[dict]:
    return [{"value": v, "label": t} for v, t in eservices_shared._options(loc)
            if (v or "").strip() and v.strip() != "0" and not re.search(r"select", t or "", re.I)]


def _advance(state: dict) -> dict:
    """Pick each dropdown in turn from state['want']; stop at the first one that needs the person's choice."""
    page, want = state["page"], state["want"]
    for key, sel, what, code_key in CHAIN:
        if key in state["done"]:
            continue
        loc = page.locator(sel)
        is_select = (loc.evaluate("el => el.tagName") or "").upper() == "SELECT"
        if not is_select:                               # some towns take the survey number in a text box
            if key == "survey_no":
                if not want.get("survey_no"):
                    return {"status": "need", "field": key, "label": what}
                eservices_shared.fill_survey_and_subdivision(
                    page, want["survey_no"], want.get("subdiv_no", ""), state["dialogs"],
                    survey_sel=sel, subdiv_sel="#subdivNo")
                state["done"].update({"survey_no", "subdiv_no"})
                continue
            raise FetchError(f"The {what} field on the eservices.tn.gov.in TSLR form is no longer a dropdown.", 502)
        eservices_shared.wait_for_options(page, loc, what.lower())
        opts = _real_options(loc)
        wanted, code = str(want.get(key) or "").strip(), str(want.get(code_key) or "") if code_key else ""
        try:
            if wanted or code:
                eservices_shared.choose_option(loc, code, wanted, what.lower())
            elif len(opts) == 1:
                loc.select_option(value=opts[0]["value"])
            elif key == "subdiv_no" and any(o["label"].strip() == "-" for o in opts):
                loc.select_option(label="-")
            else:
                raise FetchError("pick one", 400)
        except FetchError:
            print(f"[tslr] {what}: {wanted or '(none given)'} not decided - asking ({len(opts)} options)")
            return {"status": "choose", "field": key, "label": what, "options": opts[:400],
                    "given": wanted}
        picked = loc.input_value()
        state["picked"][key] = next((o["label"] for o in opts if o["value"] == picked), picked)
        state["done"].add(key)
        print(f"[tslr] {what}: {state['picked'][key]!r}")
        page.wait_for_timeout(300)
    if want.get("mobile_no"):
        note = eservices_shared.send_otp(page, want["mobile_no"], state["dialogs"])
        return {"status": "otp_sent", "picked": state["picked"], **note}
    return {"status": "filled", "picked": state["picked"]}


def start_search(state: dict, payload: dict) -> dict:
    if not payload.get("district"):
        raise FetchError("district is required", 400)
    captured: dict = {}
    want = {k: str(v).strip() for k, v in payload.items() if v not in (None, "")}
    state.update(captured=captured, dialogs=[], want=want, done=set(), picked={},
                 patta_no="", match_key=want.get("survey_no", ""))
    print(f"[tslr] start: {want.get('district')} / {want.get('taluk')} / town {want.get('town')!r} "
          f"ward {want.get('ward_no')!r} block {want.get('block_no')!r} survey {want.get('survey_no')!r}")
    try:
        eservices_shared.open_eservices_form(state, TSLR_LINK_TEXT, "tslr",
                                             lambda r: view_patta_service._capture_result_asset(captured, r))
        return _advance(state)
    except FetchError:
        raise
    except Exception as e:
        path = eservices_shared.save_debug([state["page"]] if state.get("page") else [], "tslr_fill_failed")
        raise FetchError(f"eservices.tn.gov.in: could not fill the TSLR form: {e} (debug: {path})", 500)


def choose(state: dict, field: str, value: str) -> dict:
    """Carry on down the chain with the value the person picked."""
    if field not in {k for k, *_ in CHAIN} and field != "mobile_no":
        raise FetchError(f"unknown field {field}", 400)
    state["want"][field] = value
    if field == "survey_no":
        state["match_key"] = value
    try:
        return _advance(state)
    except FetchError:
        raise
    except Exception as e:
        path = eservices_shared.save_debug([state["page"]], "tslr_choose_failed")
        raise FetchError(f"eservices.tn.gov.in: could not fill the TSLR form: {e} (debug: {path})", 500)


def send_otp(state: dict, mobile_no: str) -> dict:
    state["want"]["mobile_no"] = mobile_no
    return view_patta_service.send_otp(state, mobile_no)


def submit_otp(state: dict, sid: str, otp_text: str) -> dict:
    result = view_patta_service.submit_otp(state, sid, otp_text)
    if result.get("status") == "success":
        raw = result.get("raw_text", "")
        result["picked"] = state.get("picked", {})
        try:
            result["summary"] = uploads.patta_summary(raw, result.get("rows") or [])
        except Exception as e:  # noqa: BLE001
            print(f"[tslr] owner reading failed (record still shown): {e}")
        result["land"] = a_register_service.classify(raw)
        print(f"[tslr] land reading: {result['land']['verdict']} flags={result['land']['flags']}")
    return result


def download_path(sid: str) -> str:
    return view_patta_service.download_path(sid)