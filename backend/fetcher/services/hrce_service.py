"""Temple land check – Tamil Nadu HR&CE Department (hrce.tn.gov.in → Land Details).

HR&CE gates its public temple land search behind Mobile OTP + captcha at:
  1. GET  /hrcehome/landotp_verification.php?activity=land_search
  2. Fill 10-digit mobile + captcha -> submit otpland_verification('otp') -> user receives SMS OTP
  3. Fill OTP -> submit otpland_verification('save') -> unlocks /hrcehome/land_search.php?activity=land_search
  4. POST /hrcehome/ajax/homepage_view.php (pg=temple_searchdata) -> list of temples in village/taluk/district
  5. POST /hrcehome/landrpt_view.php (temple_id, action=land_search) -> land rows table
"""
import base64
import json
import os
import re
import time

from playwright.sync_api import TimeoutError as PWTimeout

from core.browser import open_session_browser
from core.config import PLAYWRIGHT_HEADLESS
from core.errors import FetchError
from services.institution_lands import match_lands, pad_code, parse_land_rows
from services.tamil import has_tamil, to_latin

BASE = "https://hrce.tn.gov.in"
OTP_PAGE = f"{BASE}/hrcehome/landotp_verification.php?activity=land_search"
SEARCH_PAGE = f"{BASE}/hrcehome/land_search.php?activity=land_search"
SOURCE = "Tamil Nadu HR&CE Department – Temple Lands Register (hrce.tn.gov.in)"
DEFAULT_TOKEN = "1234456875544"
MAX_TEMPLES = int(os.environ.get("HRCE_MAX_TEMPLES", "60"))


def _captcha_b64(page) -> str:
    cap = page.locator("#captcha").first
    cap.wait_for(state="visible", timeout=15000)
    page.wait_for_function(
        "() => { const i = document.querySelector('#captcha'); return !!i && i.complete && i.naturalWidth > 0; }",
        timeout=15000,
    )
    return "data:image/png;base64," + base64.b64encode(cap.screenshot()).decode("ascii")


def _refresh_captcha(page) -> str:
    page.evaluate(
        "() => { const i = document.querySelector('#captcha'); "
        "if (i) i.src = '../includes/captcha.php?r=' + Date.now(); }"
    )
    page.wait_for_timeout(400)
    return _captcha_b64(page)


def start(state: dict, payload: dict) -> dict:
    d = pad_code(payload.get("district_code"), 2)
    if not d:
        raise FetchError("This plot has no district code, so the HR&CE temple register cannot be searched.", 400)
    page = open_session_browser(
        state,
        lambda pw: pw.chromium.launch(headless=PLAYWRIGHT_HEADLESS),
        ignore_https_errors=True,
    )
    alerts: list[str] = []
    page.on("dialog", lambda dlg: (alerts.append(dlg.message), dlg.dismiss()))
    try:
        page.goto(OTP_PAGE, wait_until="domcontentloaded", timeout=30000)
        page.locator("#mobile_no").wait_for(state="visible", timeout=20000)
        cap_b64 = _captcha_b64(page)
    except PWTimeout:
        raise FetchError("hrce.tn.gov.in did not open in time. Try again.", 502)
    except Exception as e:
        raise FetchError(f"Could not open hrce.tn.gov.in: {e}", 502)

    state.update(want=payload, alerts=alerts, mobile="")
    print(
        f"[hrce] start: {payload.get('district')} / {payload.get('taluk')} / "
        f"{payload.get('village')} survey {payload.get('survey_no')!r}"
    )
    return {"status": "captcha", "captcha_image_base64": cap_b64, "source": SOURCE}


def new_captcha(state: dict) -> dict:
    page = state.get("page")
    if page is None:
        raise FetchError("Session expired. Start the search again.", 410)
    try:
        return {"status": "captcha", "captcha_image_base64": _refresh_captcha(page)}
    except Exception as e:
        raise FetchError(f"Could not reload the HR&CE captcha: {e}", 502)


def _visible_modal_alert(page) -> str:
    txt = page.evaluate(
        "() => { const selectors = ['.bootbox-body', '.modal.show .modal-body', '#errmsg']; "
        "for (const s of selectors) { const el = document.querySelector(s); "
        "if (el && el.offsetParent !== null && el.innerText.trim()) return el.innerText.trim(); } return ''; }"
    )
    return (txt or "").strip()


def _dismiss_bootbox(page) -> None:
    page.evaluate(
        "() => { document.querySelectorAll('.bootbox .btn, .modal.show .close, .modal.show [data-dismiss=\"modal\"]')"
        ".forEach(b => { try { b.click(); } catch {} }); }"
    )


def _read_list(raw: str) -> list:
    body = (raw or "").strip()
    if not body or body in ("[]", "null", "0"):
        return []
    starts = [i for i in (body.find("["), body.find("{")) if i >= 0]
    if starts:
        try:
            obj, _ = json.JSONDecoder().raw_decode(body[min(starts):])
            if isinstance(obj, dict):
                obj = next((v for v in obj.values() if isinstance(v, list)), [obj])
            if isinstance(obj, list):
                return [x for x in obj if isinstance(x, dict)]
        except ValueError:
            pass
    return []


def _search_unlocked(page, want: dict, mobile: str) -> dict:
    """Query temple list & land tables inside the OTP-verified HR&CE session."""
    d = pad_code(want.get("district_code"), 2)
    t = pad_code(want.get("taluk_code"), 2)
    v = pad_code(want.get("village_code"), 3)
    scope = "village" if (t and v) else "taluk" if t else "district"

    token = page.evaluate(
        "() => document.querySelector('#tokenp, input[name=\"tokenp\"]')?.value || '1234456875544'"
    ) or DEFAULT_TOKEN
    logsid = page.evaluate("() => document.querySelector('#logsid')?.value || ''") or ""

    post = {
        "scode": "33",
        "tokenp": token,
        "activity": "land_search",
        "catcode": "",
        "pg": "temple_searchdata",
        "post_param": (
            "TI-district_code~DD~AND       ,TI-taluk_code~DD~AND       ,TI-village_code~DD~AND       ,"
            "pincode~TL~,TI-temple_location~TL~AND       ,TI-temple_id~TL~,temple_name~"
        ),
        "post_paramlid": (
            "lbl_districtname,lbl_talukname,lbl_villagename,lbl_pincode,lbl_location,"
            "lbl_templeid,lbl_templeid_templename"
        ),
        "search_case": "ALL",
        "case_type": "land_temple_searchdata",
        "captchatxt": "",
        "TI-district_code": d,
        "TI-taluk_code": t if scope != "district" else "",
        "TI-village_code": v if scope == "village" else "",
        "pincode": "",
        "TI-temple_location": "",
        "TI-temple_id": "",
        "temple_name": "",
    }
    resp = page.request.post(f"{BASE}/hrcehome/ajax/homepage_view.php", form=post, timeout=25000)
    text = resp.text()
    if "success~~" not in text:
        low = text.lower()
        if "no record" in low or "not found" in low:
            return match_lands(want, scope, [], 0, [], found_status="hrce", source=SOURCE)
        clean = re.sub(r"<[^>]+>", " ", text).strip()[:160]
        raise FetchError(f"Unexpected answer from HR&CE ({clean or 'empty reply'}). Try again.", 502)

    institutions = _read_list(text.split("success~~", 1)[1])
    print(f"[hrce] {len(institutions)} temple institution(s) in this {scope}")
    checked, lands = 0, []
    for inst in institutions[:MAX_TEMPLES]:
        tid = str(inst.get("temple_id") or "").strip()
        if not tid:
            continue
        rpt = page.request.post(
            f"{BASE}/hrcehome/landrpt_view.php",
            form={"temple_id": tid, "action": "land_search", "logsid": logsid, "mobileno": mobile},
            timeout=25000,
        )
        checked += 1
        name = inst.get("temple_name") or inst.get("ttemple_name") or ""
        name_en = to_latin(name).title() if has_tamil(name) else name
        for p in parse_land_rows(rpt.text()):
            lands.append({**p, "temple_id": tid, "temple_name": name, "temple_name_en": name_en})
        time.sleep(0.35)

    res = match_lands(want, scope, institutions, checked, lands, found_status="hrce", source=SOURCE)
    print(f"[hrce] {checked} institution(s), {len(lands)} land rows read -> {res['status']}")
    return res


def send_otp(state: dict, payload: dict) -> dict:
    page = state.get("page")
    if page is None:
        raise FetchError("Session expired. Start the search again.", 410)
    mobile = re.sub(r"\D", "", str(payload.get("mobile_no") or ""))
    cap_txt = str(payload.get("captcha_text") or "").strip()
    if len(mobile) != 10:
        raise FetchError("Enter a valid 10-digit mobile number.", 400)
    if not cap_txt:
        raise FetchError("Type the captcha shown.", 400)

    state["alerts"].clear()
    _dismiss_bootbox(page)
    page.locator("#mobile_no").fill(mobile)
    page.locator("#captchatxt").fill(cap_txt)
    btn = page.locator("input[onclick*=\"otpland_verification\"], button[onclick*=\"otpland_verification\"]").first
    try:
        with page.expect_response(lambda r: "landotp_verification_form" in r.url, timeout=25000) as resp_info:
            btn.click()
        raw_reply = resp_info.value.text()
    except PWTimeout:
        raise FetchError("hrce.tn.gov.in timed out while sending the OTP. Try again.", 502)

    page.wait_for_timeout(800)
    alert_msg = " ".join(state["alerts"]) or _visible_modal_alert(page)
    low = (raw_reply + " " + alert_msg).lower()
    if "captcha" in low or "invalid captcha" in low:
        _dismiss_bootbox(page)
        return {
            "status": "captcha_wrong",
            "message": "hrce.tn.gov.in did not accept the captcha. Type the new one.",
            "captcha_image_base64": _refresh_captcha(page),
        }

    state["mobile"] = mobile
    # Recent verified mobile or instant pass opens land_search directly
    if raw_reply.strip().strip('"').startswith("success~") and ("~0~" in raw_reply or "~Y" in raw_reply):
        try:
            page.wait_for_load_state("domcontentloaded", timeout=15000)
        except PWTimeout:
            pass
        return _search_unlocked(page, state["want"], mobile)

    if "otpsend" in low or page.locator("#user_otp").is_visible():
        return {"status": "otp_sent", "message": f"OTP sent to {mobile[:2]}******{mobile[-2:]}. Enter it below."}

    if alert_msg:
        _dismiss_bootbox(page)
        raise FetchError(alert_msg, 502)
    return {"status": "otp_sent", "message": f"OTP requested for {mobile[:2]}******{mobile[-2:]}."}


def submit_otp(state: dict, payload: dict) -> dict:
    page = state.get("page")
    if page is None:
        raise FetchError("Session expired. Start the search again.", 410)
    otp = str(payload.get("otp_text") or "").strip()
    if not otp:
        raise FetchError("Enter the OTP sent to your mobile number.", 400)

    state["alerts"].clear()
    _dismiss_bootbox(page)
    page.locator("#user_otp").fill(otp)
    try:
        with page.expect_response(lambda r: "landotp_verification_form" in r.url, timeout=25000) as resp_info:
            page.evaluate("() => otpland_verification('save')")
        raw_reply = resp_info.value.text()
    except PWTimeout:
        raise FetchError("hrce.tn.gov.in timed out while verifying the OTP. Try again.", 502)

    page.wait_for_timeout(800)
    alert_msg = " ".join(state["alerts"]) or _visible_modal_alert(page)
    low = (raw_reply + " " + alert_msg).lower()
    if "invalid otp" in low or "wrong otp" in low:
        _dismiss_bootbox(page)
        return {"status": "otp_wrong", "message": "Invalid OTP. Check the SMS and try again."}

    if "captcha" in low:
        _dismiss_bootbox(page)
        return {
            "status": "captcha_wrong",
            "message": "hrce.tn.gov.in asked for a new captcha. Enter it and try again.",
            "captcha_image_base64": _refresh_captcha(page),
        }

    try:
        page.wait_for_url("**/land_search.php**", timeout=15000)
    except PWTimeout:
        pass
    page.wait_for_timeout(600)
    return _search_unlocked(page, state["want"], state.get("mobile", ""))
