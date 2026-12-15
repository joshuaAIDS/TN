import os
import re

from core.errors import FetchError
from services import eservices_shared
from services.view_patta_service import fill_place

FMB_LINK_TEXT = "FMB Sketch - (Rural / Natham)"
OTP_OK_RE = re.compile(r"verified|success", re.I)
SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")

RESULTS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "downloads", "fmb")
os.makedirs(RESULTS_DIR, exist_ok=True)

REQUIRED_FIELDS = ["district", "taluk", "village", "survey_no", "mobile_no"]

send_otp = eservices_shared.request_otp


def get_hierarchy() -> dict:
    return eservices_shared.get_hierarchy()


def get_villages(district: str, taluk: str) -> list[dict]:
    return eservices_shared.get_villages(FMB_LINK_TEXT, district, taluk)


def start_search(state: dict, payload: dict) -> dict:
    district = payload.get("district", "")
    taluk = payload.get("taluk", "")
    village = payload.get("village", "")
    survey_no = payload.get("survey_no", "")
    subdiv_no = payload.get("subdiv_no", "-")
    mobile_no = payload.get("mobile_no", "")

    if not all([district, taluk, village, survey_no]):
        raise FetchError("district, taluk, village and survey_no are all required", 400)

    captured: dict = {}

    def capture_sketch(response) -> None:
        if "FMBMapService.jsp" in response.url and response.status == 200:
            try:
                captured["body"] = response.body()
            except Exception as e:
                captured["error"] = str(e)

    state.update(captured=captured, district=district, taluk=taluk, village=village, survey_no=survey_no)
    try:
        page = eservices_shared.open_eservices_form(state, FMB_LINK_TEXT, "fmb", capture_sketch)
        fill_place(page, payload)
        dialogs = state["dialogs"]
        dialogs.clear()                                  # only messages from this form fill count
        eservices_shared.fill_survey_and_subdivision(page, survey_no, "" if subdiv_no in (None, "-") else subdiv_no,
                                                     dialogs)
        if not mobile_no:
            print("[fmb] form filled - waiting for the mobile number", flush=True)
            return {"status": "filled"}
        state["otp_note"] = eservices_shared.send_otp(page, mobile_no, dialogs)
    except FetchError:
        raise
    except Exception as e:
        path = eservices_shared.save_debug([state["page"]] if state.get("page") else [], "fmb_fill_failed")
        raise FetchError(f"eservices.tn.gov.in: could not fill the FMB Sketch form: {e} (debug: {path})", 500)

    return {"status": "otp_sent", **(state.get("otp_note") or {})}


def result_filename(state: dict) -> str:
    """File name for the sketch; place names and survey numbers can hold '/' or spaces."""
    stem = "_".join(str(state[k]) for k in ("district", "taluk", "village", "survey_no"))
    return f"FMB_{SAFE_NAME_RE.sub('_', stem)}.pdf"


def submit_otp(state: dict, otp_text: str) -> dict:
    page = state["page"]
    captured = state["captured"]
    try:
        reply = eservices_shared.confirm_otp(page, otp_text, state.setdefault("dialogs", []))
        if reply and not OTP_OK_RE.search(reply):
            return {"status": "failed", "message": f"eservices.tn.gov.in says: {reply}"}

        with page.expect_popup() as popup_info:
            page.get_by_role("button", name="Submit").click()
        popup = popup_info.value
        popup.wait_for_load_state("load", timeout=20000)
        popup.wait_for_timeout(2000)
        popup.close()

        if "body" not in captured:
            raise FetchError(captured.get("error", "eservices.tn.gov.in did not send the FMB sketch PDF."), 502)

        filename = result_filename(state)
        with open(os.path.join(RESULTS_DIR, filename), "wb") as f:
            f.write(captured["body"])
        return {"status": "success", "pdf_url": f"/api/fmb/results/{filename}"}
    except FetchError:
        raise
    except Exception as e:
        raise FetchError(f"eservices.tn.gov.in: could not submit the OTP for the FMB sketch: {e}", 500)


def result_path(filename: str) -> str:
    """Path of a saved sketch, or '' for a name that is not a plain file name."""
    if not filename or SAFE_NAME_RE.search(filename) or filename.startswith("."):
        return ""
    return os.path.join(RESULTS_DIR, filename)
