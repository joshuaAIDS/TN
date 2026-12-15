"""get_villages: village list for a district/taluk (cache, direct ajax, then browser)."""
import json
import os

from core.errors import FetchError
from services import eservices_ajax

from .constants import DIRECT_AJAX
from .get_villages_browser import _get_villages_browser
from .village_cache_path import _village_cache_path


def get_villages(link_text: str, district_value: str, taluk_value: str) -> list[dict]:
    cache_path = _village_cache_path(district_value, taluk_value)
    if os.path.exists(cache_path):
        with open(cache_path, "r", encoding="utf-8") as f:
            return json.load(f)

    if DIRECT_AJAX:
        try:
            villages = eservices_ajax.get_villages(district_value, taluk_value)
            print(f"[eservices] villages {district_value}/{taluk_value}: {len(villages)} (direct)")
            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump(villages, f, ensure_ascii=False)
            return villages
        except FetchError as e:
            if e.status_code == 503:                 # rate-limited: a browser would add more requests
                raise
            print(f"[eservices] direct village load failed ({e}); trying the browser")
    return _get_villages_browser(link_text, district_value, taluk_value, cache_path)
