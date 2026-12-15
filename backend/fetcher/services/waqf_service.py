"""Waqf land check – Tamil Nadu Waqf Board (tnwb.tn.gov.in → Waqf Lands List).

Is this survey number listed as land of a Waqf institution? The site works like the HR&CE temple-land search:
  1. GET  /webhome/land_search.php?activity=land_search   (session cookie)
  2. GET  /includes/captcha.php                            (the person types the captcha)
  3. POST /webhome/ajax/homepage_view.php  pg=temple_searchdata + district/taluk/village codes
          -> "success~~[{temple_id, temple_name, ...}, ...]"   (Waqf institutions)
  4. POST /webhome/landrpt_view.php  temple_id=...        -> table of that institution's lands
  5. Look for this survey number in this village among those lands.
Only what the site returns is reported; if it does not answer, the check says so.
"""
import base64
import http.cookiejar
import json
import os
import re
import ssl
import time
import urllib.parse
import urllib.request

from core.config import BROWSER_UA as UA
from core.errors import FetchError
from services.tamil import has_tamil, match_key, to_latin

BASE = "https://tnwb.tn.gov.in"
SEARCH_PAGE = f"{BASE}/webhome/land_search.php?activity=land_search"
DEFAULT_TOKEN = "1234456875544"            # the public form's tokenp value (read from the page when present)
MAX_INSTITUTIONS = int(os.environ.get("WAQF_MAX_INSTITUTIONS", "80"))
SOURCE = "Tamil Nadu Waqf Board – Waqf Lands List (tnwb.tn.gov.in)"
DEBUG_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "debug")


def _ssl_context():
    if os.environ.get("WAQF_IGNORE_TLS", "false").strip().lower() in ("1", "true", "yes"):
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        return ctx
    try:
        import truststore                                    # the system certificate store, as a browser uses
        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except ImportError:
        return ssl.create_default_context()


class _Site:
    def __init__(self):
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar),
                                                  urllib.request.HTTPSHandler(context=_ssl_context()))
        self.token = DEFAULT_TOKEN

    def get(self, url, timeout=20):
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": SEARCH_PAGE})
        try:
            with self.opener.open(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            raise FetchError(f"Waqf Board site did not answer ({_why(e)}).", 502)

    def post(self, path, data, timeout=25):
        req = urllib.request.Request(f"{BASE}{path}", data=urllib.parse.urlencode(data).encode(),
                                     headers={"User-Agent": UA, "Referer": SEARCH_PAGE, "Origin": BASE,
                                              "X-Requested-With": "XMLHttpRequest",
                                              "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"})
        try:
            with self.opener.open(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            raise FetchError(f"Waqf Board site did not answer ({_why(e)}).", 502)


def _why(e):
    s = str(getattr(e, "reason", e))
    if "CERTIFICATE" in s.upper():
        return s + "; install truststore (pip install truststore) in the fetcher's Python and try again"
    return s


def _captcha(site: _Site) -> str:
    img = site.get(f"{BASE}/includes/captcha.php?r={int(time.time() * 1000)}")
    if len(img) < 100:
        raise FetchError("The Waqf Board site (tnwb.tn.gov.in) did not send a captcha image. Try again in a minute.", 502)
    kind = "png" if img[:4] == b"\x89PNG" else "jpeg" if img[:2] == b"\xff\xd8" else "gif" if img[:3] == b"GIF" else "png"
    return f"data:image/{kind};base64,{base64.b64encode(img).decode()}"


def _code(v, width):
    v = str(v or "").strip()
    return v.zfill(width) if v.isdigit() else ""


def start(state: dict, payload: dict) -> dict:
    site = _Site()
    html = site.get(SEARCH_PAGE).decode("utf-8", "replace")
    m = re.search(r"tokenp['\"]?\s*[:=]\s*['\"](\d{6,})['\"]", html) or re.search(r"name=['\"]tokenp['\"][^>]*value=['\"](\d+)", html)
    if m:
        site.token = m.group(1)
    state.update(site=site, want=payload)
    print(f"[waqf] start: {payload.get('district')} / {payload.get('taluk')} / {payload.get('village')} survey {payload.get('survey_no')!r}")
    return {"status": "captcha", "captcha_image_base64": _captcha(site)}


def new_captcha(state: dict) -> dict:
    return {"status": "captcha", "captcha_image_base64": _captcha(state["site"])}


def search(state: dict, captcha_text: str) -> dict:
    site, want = state["site"], state["want"]
    if not captcha_text.strip():
        raise FetchError("Type the captcha shown.", 400)
    d, t, v = _code(want.get("district_code"), 2), _code(want.get("taluk_code"), 2), _code(want.get("village_code"), 3)
    if not d:
        raise FetchError("This plot has no district code, so the Waqf Board list cannot be searched.", 400)
    scope = "village" if (t and v) else "taluk" if t else "district"
    post = {
        "scode": "33", "tokenp": site.token, "activity": "land_search", "catcode": "", "pg": "temple_searchdata",
        "post_param": "TI-district_code~DD~AND       ,TI-taluk_code~DD~AND       ,TI-village_code~DD~AND       ,"
                      "pincode~TL~,TI-temple_location~TL~AND       ,TI-temple_id~TL~,temple_name~",
        "post_paramlid": "lbl_districtname,lbl_talukname,lbl_villagename,lbl_pincode,lbl_location,lbl_templeid,lbl_templeid_templename",
        "search_case": "ALL", "case_type": "land_temple_searchdata", "captchatxt": captcha_text.strip(),
        "TI-district_code": d, "TI-taluk_code": t if scope != "district" else "", "TI-village_code": v if scope == "village" else "",
        "pincode": "", "TI-temple_location": "", "TI-temple_id": "", "temple_name": "",
    }
    text = site.post("/webhome/ajax/homepage_view.php", post)
    if "success~~" not in text:
        low = text.lower()
        if "captcha" in low or "invalid" in low or "wrong" in low or not text.strip():
            print(f"[waqf] captcha not accepted: {text[:120]!r}")
            return {"status": "captcha_wrong", "message": "The Waqf Board site did not accept the captcha. Type the new one.",
                    "captcha_image_base64": _captcha(site)}
        if "no record" in low or "not found" in low:
            return _result(want, scope, [], 0, [])
        raise FetchError(f"Unexpected answer from the Waqf Board site (tnwb.tn.gov.in): "
                         f"{re.sub(r'<[^>]+>', ' ', text)[:160]}", 502)
    institutions = _read_list(text.split("success~~", 1)[1])
    print(f"[waqf] {len(institutions)} Waqf institution(s) in this {scope}")

    checked, lands = 0, []
    for inst in institutions[:MAX_INSTITUTIONS]:
        tid = str(inst.get("temple_id") or "").strip()
        if not tid:
            continue
        html = site.post("/webhome/landrpt_view.php", {"temple_id": tid, "action": "land_search"})
        checked += 1
        name = inst.get("temple_name") or inst.get("ttemple_name") or ""
        for p in _parcels(html):
            lands.append({**p, "waqf_id": tid, "waqf_name": name, "waqf_name_en": to_latin(name).title() if has_tamil(name) else name})
        time.sleep(0.4)                                    # pace requests to the board's site
    return _result(want, scope, institutions, checked, lands)


def _read_list(raw: str) -> list:
    """The part after 'success~~'. Normally a JSON list, but the site can add text after it
    ('[...]~~25'), wrap it in an object, or send nothing when there are no institutions."""
    body = (raw or "").strip()
    if not body or body in ("[]", "null", "0"):
        return []
    starts = [i for i in (body.find("["), body.find("{")) if i >= 0]
    if starts:
        try:
            obj, _end = json.JSONDecoder().raw_decode(body[min(starts):])   # ignores anything after the JSON
            if isinstance(obj, dict):                   # {"data": [...]} / {"records": [...]}
                obj = next((v for v in obj.values() if isinstance(v, list)), [obj])
            if isinstance(obj, list):
                return [x for x in obj if isinstance(x, dict)]
        except ValueError:
            pass
    os.makedirs(DEBUG_DIR, exist_ok=True)
    path = os.path.join(DEBUG_DIR, f"waqf_answer_{int(time.time())}.txt")
    with open(path, "w", encoding="utf-8") as f:
        f.write(raw or "")
    print(f"[waqf] could not read the institution list; first 300 chars: {body[:300]!r} (saved to {path})")
    raise FetchError(f"The Waqf Board site returned its institution list in an unrecognised format. "
                     f"The reply was saved to {path}.", 502)


def _cells(row_html):
    return [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", c)).strip()
            for c in re.findall(r"<td[^>]*>(.*?)</td>", row_html, re.S | re.I)]


def _blank_dash(x: str) -> str:
    return "" if x in ("-", "–", "") else x


def _parcels(html):
    """Rows of landrpt_view.php: Sl, A-register, Patta details, District, Taluk, Village, Town, Ward, Block,
    Rural/Urban, Old Sur.No, Sur.No, Sub-div, Extent[, Patta no]."""
    out = []
    clean = _blank_dash
    for row in re.split(r"<tr[^>]*>", html, flags=re.I):
        c = _cells(row)
        if len(c) < 14 or not c[0].rstrip(".").isdigit():
            continue
        out.append({"district": clean(c[3]), "taluk": clean(c[4]), "village": clean(c[5]), "town": clean(c[6]),
                    "ward": clean(c[7]), "block": clean(c[8]), "area": clean(c[9]), "old_survey": clean(c[10]),
                    "survey": clean(c[11]), "subdiv": clean(c[12]), "extent": clean(c[13]),
                    "patta": clean(c[14]) if len(c) > 14 else ""})
    return out


def _norm(s):
    return re.sub(r"[\s.]", "", str(s or "")).upper().lstrip("0")


def _same_place(a, b):
    if not a or not b:
        return None
    ka, kb = match_key(a), match_key(b)
    return bool(ka and kb and (ka == kb or ka in kb or kb in ka))


def _result(want, scope, institutions, checked, lands):
    s_no, sub = _norm(want.get("survey_no")), _norm(want.get("sub_division"))
    sub = "" if sub in ("", "-", "0") else sub
    village = want.get("village") or ""
    matches, check = [], []
    for p in lands:
        ps, pd = _norm(p["survey"]), _norm(p["subdiv"])
        if "/" in ps and not pd:                           # "71/6" in one cell
            ps, pd = ps.split("/", 1)
        if not s_no or ps != s_no:
            continue
        place = _same_place(village, p["village"] or p["town"])
        if place is False:
            continue
        pd = "" if pd in ("", "-", "0") else pd
        item = {**p, "village_checked": place is True}
        if sub and pd and pd != sub:
            check.append({**item, "why": "same survey number, different sub-division"})
        elif place is None:
            check.append({**item, "why": "village name could not be compared"})
        else:
            matches.append(item)
    status = "waqf" if matches else "check" if check else "clear"
    print(f"[waqf] {checked} institution(s), {len(lands)} land rows read -> {status}")
    return {"status": status, "matches": matches[:10], "check": check[:10], "scope": scope,
            "institutions_found": len(institutions), "institutions_checked": checked,
            "land_rows_read": len(lands), "capped": len(institutions) > checked,
            "source": SOURCE,
            "searched": {"district": want.get("district"), "taluk": want.get("taluk"), "village": village,
                         "survey_no": want.get("survey_no"), "sub_division": want.get("sub_division", "")}}