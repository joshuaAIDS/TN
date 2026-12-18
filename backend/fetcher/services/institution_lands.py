"""Shared HTML table parsing and survey-matching helpers for TN institution land portals (Waqf / HR&CE)."""
import re

from services.tamil import match_key


def pad_code(v, width: int) -> str:
    v = str(v or "").strip()
    return v.zfill(width) if v.isdigit() else ""


def norm_survey(s) -> str:
    return re.sub(r"[\s.]", "", str(s or "")).upper().lstrip("0")


def same_place(a: str, b: str):
    if not a or not b:
        return None
    ka, kb = match_key(a), match_key(b)
    return bool(ka and kb and (ka == kb or ka in kb or kb in ka))


def _cells(row_html: str) -> list[str]:
    return [
        re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", c)).strip()
        for c in re.findall(r"<td[^>]*>(.*?)</td>", row_html, re.S | re.I)
    ]


def _blank_dash(x: str) -> str:
    return "" if x in ("-", "–", "") else x


def parse_land_rows(html: str) -> list[dict]:
    """Rows of landrpt_view.php: Sl, A-register, Patta details, District, Taluk, Village, Town, Ward, Block,
    Rural/Urban, Old Sur.No, Sur.No, Sub-div, Extent[, Patta no]."""
    out = []
    clean = _blank_dash
    for row in re.split(r"<tr[^>]*>", html or "", flags=re.I):
        c = _cells(row)
        if len(c) < 14 or not c[0].rstrip(".").isdigit():
            continue
        out.append({
            "district": clean(c[3]),
            "taluk": clean(c[4]),
            "village": clean(c[5]),
            "town": clean(c[6]),
            "ward": clean(c[7]),
            "block": clean(c[8]),
            "area": clean(c[9]),
            "old_survey": clean(c[10]),
            "survey": clean(c[11]),
            "subdiv": clean(c[12]),
            "extent": clean(c[13]),
            "patta": clean(c[14]) if len(c) > 14 else "",
        })
    return out


def match_lands(want: dict, scope: str, institutions: list, checked: int, lands: list, *,
                found_status: str, source: str) -> dict:
    """Compare institution land rows against the requested survey number, sub-division and village."""
    s_no, sub = norm_survey(want.get("survey_no")), norm_survey(want.get("sub_division"))
    sub = "" if sub in ("", "-", "0") else sub
    village = want.get("village") or ""
    matches, check = [], []
    for p in lands:
        ps, pd = norm_survey(p.get("survey")), norm_survey(p.get("subdiv"))
        if "/" in ps and not pd:
            ps, pd = ps.split("/", 1)
        if not s_no or ps != s_no:
            continue
        place = same_place(village, p.get("village") or p.get("town") or "")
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
    status = found_status if matches else "check" if check else "clear"
    return {
        "status": status,
        "matches": matches[:10],
        "check": check[:10],
        "scope": scope,
        "institutions_found": len(institutions),
        "institutions_checked": checked,
        "land_rows_read": len(lands),
        "capped": len(institutions) > checked,
        "source": source,
        "searched": {
            "district": want.get("district"),
            "taluk": want.get("taluk"),
            "village": village,
            "survey_no": want.get("survey_no"),
            "sub_division": want.get("sub_division", ""),
        },
    }
