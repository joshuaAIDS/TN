"""Guideline value from tnreginet.gov.in with plain HTTP requests (no browser), cached.

The home page's "Guideline Search" box fills its lists and runs the search with these POSTs (homePage JS,
checked in Nov 2026). The page itself gives the session cookie and the `_csrf` token:
  webHP?requestType=ApplicationRH&actionVal=getSroOptionByDistrict&screenId=7000054&districtId=<id>
      -> <option value='20060'>Gooduvancheri</option>...
  webHP?requestType=ApplicationRH&actionVal=getVillageOptionBySro&fromHomeScreen=1&screenId=7000054
      &sroId=<id>&stSurvey=2                                       -> <option value='112'>Adhanoor</option>...
  webHP?requestType=ApplicationRH&actionVal=criteriaSearch&screenId=7000054&fromHome=1&_csrf=<t>
      form: sroName, villageName, searchCriteria=2 (survey), txt_SearchCriteria=<survey>, cmb_reg_village=<id>
      -> <table id="searchTable"> Sr.No. | Survey/Subdivision | British value | Metric value | Classification |
         Effective start date | G.O.
Four small requests take about 2 s, against a full browser run. Lists are cached for a day and answers for
GUIDELINE_CACHE_H hours (default 24), so a second look at the same survey is instant.
"""
import difflib
import html
import http.cookiejar
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser

from core.config import BROWSER_UA as UA
from core.errors import FetchError
from core.ttl_cache import TTLCache
from services.eservices_shared.name_key import _name_key

HOME_PATH = "portal/webHP?requestType=ApplicationRH&actionVal=homePage&screenId=114&UserLocaleID=en"
SRO_PATH = "portal/webHP?requestType=ApplicationRH&actionVal=getSroOptionByDistrict&screenId=7000054&districtId={}"
VILLAGE_PATH = ("portal/webHP?requestType=ApplicationRH&actionVal=getVillageOptionBySro&fromHomeScreen=1"
                "&screenId=7000054&sroId={}&stSurvey=2")
SEARCH_PATH = "portal/webHP?requestType=ApplicationRH&actionVal=criteriaSearch&screenId=7000054&fromHome=1&_csrf={}"
CSRF_RE = re.compile(r"var csrf = '([0-9a-fA-F-]{20,})'")
DISTRICT_BLOCK_RE = re.compile(r'id="districtList".*?</select>', re.S)
OPTION_RE = re.compile(r"""<option value=["']?([^"' >]+)["']?[^>]*>([^<]*)</option>""", re.I)
SURVEY_RE = re.compile(r"^\d{1,5}$")
TIMEOUT_S = 30
SESSION_TTL_S = 20 * 60          # the portal's session (and its csrf token) is renewed after this
LIST_TTL_S = 24 * 3600
ANSWER_TTL_S = float(os.environ.get("GUIDELINE_CACHE_H", "24")) * 3600
CACHE_MAX = 2000


LISTS = TTLCache(CACHE_MAX, LIST_TTL_S)
ANSWERS = TTLCache(CACHE_MAX, ANSWER_TTL_S)


class _Session:
    """cookie jar + csrf token of one portal session, shared by all lookups and renewed when old or refused"""

    def __init__(self):
        self.lock = threading.Lock()
        self.opener, self.csrf, self.home, self.at = None, "", "", 0.0

    def _open(self, origin):
        jar = http.cookiejar.CookieJar()
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        page = _request(opener, f"{origin}/{HOME_PATH}")
        m = CSRF_RE.search(page)
        if not m:
            raise FetchError("tnreginet.gov.in changed its home page: the guideline search token was not found.", 502)
        self.opener, self.csrf, self.home, self.at = opener, m.group(1), page, time.time()

    def get(self, origin, fresh=False):
        with self.lock:
            if fresh or not self.opener or time.time() - self.at > SESSION_TTL_S:
                self._open(origin)
            return self.opener, self.csrf, self.home


SESSION = _Session()


def _request(opener, url, form=None, referer=None):
    headers = {"User-Agent": UA, "Accept-Language": "en-IN,en;q=0.9"}
    data = None
    if form is not None:
        data = urllib.parse.urlencode(form).encode()
        headers.update({"X-Requested-With": "XMLHttpRequest", "Accept": "*/*",
                        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"})
    if referer:
        headers["Referer"] = referer
    try:
        with opener.open(urllib.request.Request(url, data=data, headers=headers), timeout=TIMEOUT_S) as r:
            return r.read().decode(r.headers.get_content_charset() or "utf-8", errors="replace")
    except urllib.error.HTTPError as e:
        raise FetchError(f"tnreginet.gov.in returned HTTP {e.code} for the guideline value search.", 502)
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise FetchError(f"tnreginet.gov.in did not answer the guideline value search: {getattr(e, 'reason', e)}", 502)


def options(text: str) -> list[tuple[str, str]]:
    """(value, label) of every real <option> (not "- Select -")"""
    out = []
    for v, t in OPTION_RE.findall(text):
        t = html.unescape(t).strip()
        if v not in ("-1", "0", "") and not re.search(r"select", t, re.I):
            out.append((v, t))
    return out


def match(opts: list[tuple[str, str]], wanted: str, what: str) -> tuple[str, str]:
    """the option named `wanted`: same text, else containing it, else the closest spelling"""
    w = re.sub(r"\s+", " ", wanted or "").strip().lower()
    hit = (next((o for o in opts if o[1].lower() == w), None)
           or next((o for o in opts if w and w in o[1].lower()), None))
    if not hit:
        keys = {_name_key(t): (v, t) for v, t in opts}
        close = difflib.get_close_matches(_name_key(wanted), list(keys), n=1, cutoff=0.8)
        hit = keys[close[0]] if close else None
    if not hit:
        raise FetchError(f"The tnreginet.gov.in guideline value {what} list has no '{wanted}'. It shows: "
                         f"{', '.join(t for _, t in opts[:12])}…", 400)
    return hit


class _Table(HTMLParser):
    """header and body cells of <table id="searchTable">"""

    def __init__(self):
        super().__init__()
        self.depth, self.cell, self.row, self.head, self.rows, self.in_head = 0, None, None, [], [], False

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            if self.depth or dict(attrs).get("id") == "searchTable":
                self.depth += 1
        elif self.depth == 1:
            if tag == "thead":
                self.in_head = True
            elif tag == "tr":
                self.row = []
            elif tag in ("td", "th"):
                self.cell = []

    def handle_endtag(self, tag):
        if tag == "table" and self.depth:
            self.depth -= 1
        elif self.depth == 1:
            if tag in ("td", "th") and self.cell is not None and self.row is not None:
                self.row.append(re.sub(r"\s+", " ", "".join(self.cell)).strip())
                self.cell = None
            elif tag == "tr" and self.row is not None:
                (self.head if self.in_head else self.rows).append(self.row)
                self.row = None
            elif tag == "thead":
                self.in_head = False

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)


def parse_result(page: str) -> tuple[list[str], list[dict]] | None:
    """(header, rows) of the answer, ([], []) when it found nothing, None when the page is not an answer at all"""
    if 'id="searchTable"' not in page:
        return ([], []) if re.search(r"No(thing| record| data| item)s? (was |were )?found", page, re.I) else None
    t = _Table()
    t.feed(page)
    head = t.head[0] if t.head else []
    rows = [{"survey": c[1], "value_british": c[2], "value_metric": c[3],
             "classification": c[4] if len(c) > 4 else "", "effective_from": c[5] if len(c) > 5 else ""}
            for c in t.rows if len(c) >= 4]
    return head, rows


def _lists(origin, opener, csrf, home, reg_district, sro):
    """(district, sro, villages) option tuples, from the cache when it has them"""
    key = ("d", origin)
    districts = LISTS.get(key)
    if not districts:
        block = DISTRICT_BLOCK_RE.search(home)
        districts = options(block.group(0)) if block else []
        if not districts:
            raise FetchError("tnreginet.gov.in changed its home page: the guideline district list was not found.", 502)
        LISTS.put(key, districts)
    d = match(districts, reg_district, "district")
    srokey = ("s", origin, d[0])
    sros = LISTS.get(srokey)
    if not sros:
        sros = options(_request(opener, f"{origin}/{SRO_PATH.format(d[0])}", {"_csrf": csrf}, f"{origin}/portal/webHP"))
        if not sros:
            raise FetchError(f"tnreginet.gov.in sent no SRO list for {d[1]}.", 502)
        LISTS.put(srokey, sros)
    s = match(sros, sro, "SRO")
    vkey = ("v", origin, s[0])
    villages = LISTS.get(vkey)
    if not villages:
        villages = options(_request(opener, f"{origin}/{VILLAGE_PATH.format(s[0])}", {"_csrf": csrf},
                                    f"{origin}/portal/webHP"))
        if not villages:
            raise FetchError(f"tnreginet.gov.in sent no village list for {s[1]}.", 502)
        LISTS.put(vkey, villages)
    return d, s, villages


def search(origin: str, reg_district: str, sro: str, reg_village: str, survey: str) -> dict:
    """{place: (district, sro, village) labels, header, rows, cached}; raises FetchError"""
    survey = str(survey).strip()
    if not SURVEY_RE.match(survey):
        raise FetchError(f"The guideline value search takes a survey number in digits only (got '{survey}').", 400)
    for attempt in (0, 1):                           # a refused, expired session is renewed once
        opener, csrf, home = SESSION.get(origin, fresh=attempt == 1)
        d, s, villages = _lists(origin, opener, csrf, home, reg_district, sro)
        v = match(villages, reg_village, "village")
        key = (origin, v[0], survey)
        hit = ANSWERS.get(key)
        if hit:
            return {**hit, "cached": True}
        form = {"zoneName": "", "sroName": s[1], "villageName": v[1], "searchCriteria": "2",
                "txt_SearchCriteria": survey, "cmb_reg_village": v[0], "_csrf": csrf}
        page = _request(opener, f"{origin}/{SEARCH_PATH.format(csrf)}", form, f"{origin}/portal/webHP")
        parsed = parse_result(page)
        if parsed is not None:
            head, rows = parsed
            out = {"place": (d[1], s[1], v[1]), "header": head, "rows": rows}
            ANSWERS.put(key, out)
            return {**out, "cached": False}
    raise FetchError("tnreginet.gov.in did not answer the guideline value search with a result table.", 502)
