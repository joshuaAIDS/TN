"""In-app Andhra Pradesh Temple Land check via IGRS AP Section 22-A Prohibited Properties JSON API.

Queries registration.ap.gov.in/igrspi/v1/mvHandle/... directly (no captcha, no OTP, no browser redirect).
"""
import difflib
import json
import re
import ssl
import time
import urllib.parse
import urllib.request

from core.config import BROWSER_UA as UA
from core.errors import FetchError
from services.institution_lands import norm_survey

BASE = "https://registration.ap.gov.in/igrspi/v1/mvHandle"
REFERER = "https://registration.ap.gov.in/igrs/ppProperty"
SOURCE = "IGRS Andhra Pradesh – Temple & Section 22-A Register (registration.ap.gov.in)"

_TEMPLE_RE = re.compile(
    r"\btemple\b|devasthanam|swamy|swami|s\.t\.|choultry|\bmath\b|\bmutt\b|satram|"
    r"endowment|kovil|koil|கோவில்|கோயில்|దేవాలయ|దేవస్థాన",
    re.I,
)

# Undivided (13-district snapshot) -> candidate 28-district IGRS AP codes (in priority order).
_SPLIT_DISTRICTS = {
    "anantapur": ["12", "25"],
    "chittoor": ["10", "23", "24"],
    "eastgodavari": ["04", "17", "18", "15", "27"],
    "guntur": ["07", "22", "21"],
    "krishna": ["06", "20", "19"],
    "kurnool": ["13", "26"],
    "prakasam": ["08", "21", "28", "09"],
    "spsrnellore": ["09", "23"],
    "nellore": ["09", "23"],
    "srikakulam": ["01", "14"],
    "visakhapatanam": ["03", "16", "15"],
    "visakhapatnam": ["03", "16", "15"],
    "vizianagaram": ["02", "14", "16"],
    "westgodavari": ["05", "19", "27"],
    "ysr": ["11", "24"],
    "ysrkadapa": ["11", "24"],
    "kadapa": ["11", "24"],
}

_CACHE_TTL_S = 3600
_CACHE: dict[str, tuple[float, object]] = {}


def _ssl_ctx():
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


def _norm_name(s: str) -> str:
    s = re.sub(r"\s*\([^)]*\)|\bh\s*/\s*o\b.*$", "", str(s or ""), flags=re.I)
    return re.sub(r"[^a-z0-9]", "", s.lower())


def _get_json(path: str) -> list:
    now = time.monotonic()
    hit = _CACHE.get(path)
    if hit and (now - hit[0]) < _CACHE_TTL_S:
        return hit[1]
    req = urllib.request.Request(
        f"{BASE}/{path}",
        headers={"User-Agent": UA, "Accept": "application/json", "Referer": REFERER},
    )
    try:
        with urllib.request.urlopen(req, timeout=20, context=_ssl_ctx()) as r:
            obj = json.loads(r.read().decode("utf-8", "replace"))
    except Exception as e:
        raise FetchError(f"IGRS AP prohibited-property register did not answer ({e}).", 502)
    data = obj.get("data") if isinstance(obj, dict) else []
    if not isinstance(data, list):
        data = []
    _CACHE[path] = (now, data)
    return data


def _pick_by_name(items: list[dict], name_key: str, want: str) -> dict | None:
    target = _norm_name(want)
    if not target:
        return None
    for it in items:
        if _norm_name(it.get(name_key, "")) == target:
            return it
    for it in items:
        k = _norm_name(it.get(name_key, ""))
        if k and (target in k or k in target):
            return it
    names = {_norm_name(it.get(name_key, "")): it for it in items if it.get(name_key)}
    close = difflib.get_close_matches(target, names.keys(), n=1, cutoff=0.78)
    return names[close[0]] if close else None


def _resolve_village(district: str, mandal: str, village: str) -> tuple[str, str, str, str]:
    """Return (dist_name, mandal_name, village_name, webland_code)."""
    dists = _get_json("getDist")
    d_key = _norm_name(district)
    candidates: list[dict] = []
    exact_d = _pick_by_name(dists, "DISTRICT_NAME", district)
    if exact_d:
        candidates.append(exact_d)
    for code in _SPLIT_DISTRICTS.get(d_key, []):
        d_obj = next((d for d in dists if d.get("DISTRICT_CODE") == code), None)
        if d_obj and d_obj not in candidates:
            candidates.append(d_obj)

    if not candidates:
        raise FetchError(f"District '{district}' was not found on IGRS AP.", 404)

    for d_obj in candidates:
        dc = d_obj.get("DISTRICT_CODE", "")
        mandals = _get_json(f"getMandal?DISTRICT_CODE={urllib.parse.quote(dc)}")
        m_obj = _pick_by_name(mandals, "MANDAL_NAME", mandal)
        if not m_obj:
            continue
        mc = m_obj.get("MANDAL_CODE", "")
        villages = _get_json(f"getVillage?DISTRICT_CODE={urllib.parse.quote(dc)}&MANDAL_CODE={urllib.parse.quote(mc)}")
        v_obj = _pick_by_name(villages, "VILLAGE_NAME", village)
        if v_obj and v_obj.get("WEBLAND_CODE"):
            return (
                d_obj.get("DISTRICT_NAME", district),
                m_obj.get("MANDAL_NAME", mandal),
                v_obj.get("VILLAGE_NAME", village),
                str(v_obj["WEBLAND_CODE"]),
            )

    raise FetchError(
        f"Village '{village}' ({mandal} mandal, {district}) was not found on IGRS AP.",
        404,
    )


def _is_temple_row(row: dict) -> bool:
    txt = f"{row.get('H_NAME') or ''} {row.get('OTH_REF') or ''}"
    return bool(_TEMPLE_RE.search(txt))


def lookup_temple_land(payload: dict) -> dict:
    district = (payload.get("district") or "").strip()
    mandal = (payload.get("taluk") or payload.get("mandal") or "").strip()
    village = (payload.get("village") or "").strip()
    survey_no = str(payload.get("survey_no") or "").strip()
    sub_division = str(payload.get("sub_division") or "").strip()
    if not (district and mandal and village and survey_no):
        raise FetchError("District, mandal, village and survey number are required.", 400)

    d_name, m_name, v_name, webland_code = _resolve_village(district, mandal, village)
    rows = _get_json(f"getProbhitedRuralReport?&VILL_CODE={urllib.parse.quote(webland_code)}")
    adangal_rows = _get_json(f"section22A/adangal?villageCode={urllib.parse.quote(webland_code)}")

    all_rows = list(rows)
    for r in adangal_rows:
        if isinstance(r, dict):
            all_rows.append(r)

    s_want = norm_survey(survey_no)
    sub_want = norm_survey(sub_division)
    sub_want = "" if sub_want in ("", "-", "0") else sub_want

    temple_village_total = sum(1 for r in all_rows if _is_temple_row(r))
    temple_matches, other_matches = [], []

    for r in all_rows:
        raw_s = str(r.get("SURVEY_NO") or r.get("surveyNo") or "").strip()
        raw_sub = str(r.get("SUB_SURVEY_NO") or r.get("subSurveyNo") or "").strip()
        ps, pd = norm_survey(raw_s), norm_survey(raw_sub)
        if "/" in ps and not pd:
            ps, pd = ps.split("/", 1)
        if not s_want or ps != s_want:
            continue
        pd = "" if pd in ("", "-", "0") else pd
        sv_display = f"{raw_s}/{raw_sub}" if raw_sub and raw_sub not in ("-", "null", "None") else raw_s
        holder = (r.get("H_NAME") or r.get("holderName") or "").strip()
        ref = (r.get("OTH_REF") or r.get("otherRef") or "").strip()
        gaz = " · ".join(x for x in ((r.get("NOTI_GAZ_NO") or "").strip(), (r.get("NOTI_GAZ_DT") or "").strip()) if x)
        ext = str(r.get("EXTENT") or "").strip()
        is_temple = _is_temple_row(r)
        same_sub = not (sub_want and pd and pd != sub_want)
        item = {
            "temple_id": (r.get("NOTI_GAZ_NO") or webland_code).strip(),
            "temple_name": (holder if holder and holder != "-" else ref) or "Prohibited property (22-A)",
            "village": v_name.title(),
            "survey": raw_s,
            "subdiv": raw_sub if raw_sub not in ("-", "null", "None") else "",
            "survey_display": sv_display,
            "extent": f"{ext} acres" if ext else "",
            "reference": ref if ref and ref != "-" else "",
            "holder": holder if holder and holder != "-" else "",
            "notification": gaz,
            "why": ("" if is_temple else f"Section 22-A entry ({ref or holder or 'Prohibited'})")
            + ("" if same_sub else "; different sub-division"),
            "is_temple": is_temple,
        }
        if is_temple and same_sub:
            temple_matches.append(item)
        else:
            other_matches.append(item)

    status = "hrce" if temple_matches else "check" if other_matches else "clear"
    return {
        "status": status,
        "state": "AP",
        "matches": temple_matches[:15],
        "check": other_matches[:15],
        "scope": "village",
        "institutions_found": temple_village_total,
        "institutions_checked": temple_village_total,
        "land_rows_read": len(all_rows),
        "capped": False,
        "source": SOURCE,
        "resolved": {"district": d_name, "mandal": m_name, "village": v_name, "webland_code": webland_code},
        "searched": {"district": district, "taluk": mandal, "village": village, "survey_no": survey_no, "sub_division": sub_division},
    }
