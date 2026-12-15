"""A-Register extract (eservices.tn.gov.in → "View A-Register Extract - (Rural / Natham)").

The village's master land register: for each survey / sub-division, whether the land is private
(ryotwari) or government (poramboke), and what kind (temple / inam, water body, natham, road, burial
ground). The form works like View Patta in survey mode, so the OTP and result reading reuse
view_patta_service.
"""
import re

from core.errors import FetchError
from services import eservices_shared, view_patta_service

ESERVICES_URL = view_patta_service.ESERVICES_URL
A_REGISTER_LINK_TEXT = "View A-Register Extract"
SURVEY_INPUT = "#surveyNo"
SUBDIV_SELECT = "#subdivNo"

send_otp = view_patta_service.send_otp


def _choose_land_type(page, natham: bool) -> None:
    """Tick Rural or Natham (Rural is the portal's default), by value, else by order."""
    radios = page.locator("input[type=radio][name*='land' i], #landtype")
    n = radios.count()
    if not n:
        return
    for i in range(n):
        v = (radios.nth(i).get_attribute("value") or "").lower()
        if (natham and v.startswith("n")) or (not natham and v.startswith("r")):
            radios.nth(i).check()
            return
    radios.nth(1 if natham and n > 1 else 0).check()


def start_search(state: dict, payload: dict) -> dict:
    for f in ("district", "taluk", "village", "survey_no"):
        if not payload.get(f):
            raise FetchError("district, taluk, village and survey_no are all required", 400)
    print(f"[a-register] start_search: {payload['district']!r} / {payload['taluk']!r} / {payload['village']!r} "
          f"survey {payload['survey_no']!r} sub-div {payload.get('sub_division')!r}")

    captured: dict = {}
    state.update(captured=captured, patta_no="", match_key=payload["survey_no"], dialogs=[])
    try:
        page = eservices_shared.open_eservices_form(state, A_REGISTER_LINK_TEXT, "a-register",
                                                    lambda r: view_patta_service._capture_result_asset(captured, r))
        view_patta_service.fill_place(page, payload)
        _choose_land_type(page, bool(payload.get("natham")))
        page.locator(SURVEY_INPUT).wait_for(state="visible", timeout=10000)
        state["dialogs"].clear()
        eservices_shared.fill_survey_and_subdivision(
            page, payload["survey_no"], payload.get("sub_division", ""), state["dialogs"],
            survey_sel=SURVEY_INPUT, subdiv_sel=SUBDIV_SELECT)
        if not payload.get("mobile_no"):
            return {"status": "filled"}
        state["otp_note"] = eservices_shared.send_otp(page, payload["mobile_no"], state["dialogs"])
    except FetchError:
        raise
    except Exception as e:
        path = eservices_shared.save_debug([state["page"]] if state.get("page") else [], "areg_fill_failed")
        raise FetchError(f"eservices.tn.gov.in: could not fill the A-Register form: {e} (debug: {path})", 500)
    return {"status": "otp_sent", **(state.get("otp_note") or {})}


def submit_otp(state: dict, sid: str, otp_text: str) -> dict:
    result = view_patta_service.submit_otp(state, sid, otp_text)
    if result.get("status") == "success":
        result["land"] = classify(result.get("raw_text", ""))
        print(f"[a-register] land reading: {result['land']['verdict']} flags={result['land']['flags']}")
    return result


def download_path(sid: str) -> str:
    return view_patta_service.download_path(sid)


# Words seen in A-Register classification, owner and remarks columns. They are matched on the whole
# text, so a hit is a flag to confirm on the extract, not a legal finding.
FLAG_WORDS = {
    "temple": ["கோவில்", "கோயில்", "அருள்மிகு", "தேவஸ்தானம்", "தேவஸ்தான", "மடம்", "temple", "devasthanam", "koil", "kovil", "arulmigu", "mutt"],
    "water_body": ["ஏரி", "குளம்", "குட்டை", "கண்மாய்", "கண்மாய", "ஊருணி", "ஓடை", "வாய்க்கால்", "தாங்கல்", "நீர்நிலை", "ஆற்றுப்",
                   "eri", "kulam", "kuttai", "kanmoi", "kanmai", "oorani", "odai", "vaikkal", "thangal", "tank poramboke", "water body", "river"],
    "poramboke": ["புறம்போக்கு", "poramboke", "porambokku", "purambokku"],
    "government": ["அரசு நிலம்", "அரசு புறம்போக்கு", "அனாதீனம்", "அநாதீனம்", "government land", "anadheenam", "anatheenam"],
    "natham": ["நத்தம்", "natham"],
    "burial": ["மயானம்", "சுடுகாடு", "இடுகாடு", "burial", "mayanam", "cremation"],
    "road": ["சாலை புறம்போக்கு", "வண்டிப்பாதை", "பாதை புறம்போக்கு", "road poramboke", "cart track"],
    "inam": ["இனாம்", "inam"],
}
PRIVATE_WORDS = ["ரயத்துவாரி", "ரையத்துவாரி", "ryotwari", "rayatwari", "patta land"]
# The irrigation-source field names the tank that waters the field, not the land itself; cut it and the footer.
_IRRIGATION = re.compile(r"(பாசன\s*ஆதாரம்|source of irrigation|irrigation source)[^\n]*?(?=\s\d{1,2}\s*\.|\n|$)", re.I)
_FOOTER = re.compile(r"(மேற்கண்ட\s*தகவல்|the above information|computer[- ]generated).*", re.I | re.S)
RESTRICTED = ("temple", "water_body", "poramboke", "government", "burial", "road")
LABELS = {"temple": "Temple / religious institution land", "water_body": "Water body (eri / kulam / channel)",
          "poramboke": "Poramboke (government common land)", "government": "Government land",
          "natham": "Natham (village site)", "burial": "Burial / cremation ground",
          "road": "Road / pathway poramboke", "inam": "Inam land (check grant terms)"}


def _has(low: str, word: str) -> bool:
    """Tamil words: plain substring (suffixes are glued on). English: whole word only, so 'inam' doesn't hit 'Dinamani'."""
    w = word.lower()
    if re.search(r"[a-z]", w):
        return re.search(rf"(?<![a-z]){re.escape(w)}(?![a-z])", low) is not None
    return w in low


def classify(text: str) -> dict:
    """Land-type flags and a verdict (restricted / private / check / unknown) from a land record's text."""
    body = _FOOTER.sub(" ", text or "")
    body = _IRRIGATION.sub(" ", body)
    low = " " + re.sub(r"\s+", " ", body).lower() + " "
    hits = {k: sorted({w for w in words if _has(low, w)}) for k, words in FLAG_WORDS.items()}
    flags = [k for k, v in hits.items() if v]
    private = any(_has(low, w) for w in PRIVATE_WORDS)
    restricted = [f for f in flags if f in RESTRICTED]
    if restricted:
        verdict = "restricted"
    elif private:
        verdict = "private"
    elif flags:
        verdict = "check"          # natham or inam only
    else:
        verdict = "unknown"
    return {"verdict": verdict, "private": private, "flags": flags,
            "labels": [LABELS[f] for f in flags], "words": {k: v for k, v in hits.items() if v}}