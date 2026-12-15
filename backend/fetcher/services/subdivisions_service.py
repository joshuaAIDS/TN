"""Sub-divisions eservices.tn.gov.in lists today for a survey number (no captcha, no OTP).

The map's survey polygons are a 2023-24 TNGIS snapshot; this tells the person whether a newer
sub-division (e.g. 148/1A2) exists on the revenue records now. Answers are cached so a repeat
search costs no portal requests, and after an HTTP 429 the portal is left alone for a while.
"""
import re
import time
from datetime import datetime, timezone

from core.errors import FetchError
from core.ttl_cache import TTLCache
from services import eservices_ajax

SOURCE = "eservices.tn.gov.in, View Patta (rural)"
CACHE_TTL_S = 6 * 3600
CACHE_SIZE = 512
COOLDOWN_S = 15 * 60

CODE_RE = re.compile(r"^\d{1,4}$")
SURVEY_RE = re.compile(r"^[0-9A-Z]{1,6}$")          # the portal's survey box takes up to 6 characters

_cache = TTLCache(CACHE_SIZE, CACHE_TTL_S)
_state = {"blocked_until": 0.0}


def _key(district, taluk, village, survey):
    codes = [str(c).strip() for c in (district, taluk, village)]
    if not all(CODE_RE.match(c) for c in codes):
        raise FetchError("district, taluk and village must be numeric revenue codes", 400)
    base = re.sub(r"\s+", "", str(survey or "").upper()).split("/")[0]
    if not SURVEY_RE.match(base):
        raise FetchError("survey must be a survey number such as 148 or 148/1A", 400)
    return codes[0].zfill(2), codes[1], codes[2], base


def lookup(district, taluk, village, survey, clock=time.monotonic):
    key = _key(district, taluk, village, survey)
    hit = _cache.get(key)
    if hit is not None:
        return hit
    if clock() < _state["blocked_until"]:
        raise FetchError(eservices_ajax.RATE_LIMIT_MSG, 429)
    try:
        known, codes = eservices_ajax.list_subdivisions(*key)
    except FetchError as e:
        if e.status_code == 503:                     # eservices_ajax reports the portal's 429 as 503
            _state["blocked_until"] = clock() + COOLDOWN_S
            raise FetchError(str(e), 429)
        raise
    result = {"survey_no": key[3], "known": known, "subdivisions": codes, "source": SOURCE,
              "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    _cache.put(key, result)
    return result
