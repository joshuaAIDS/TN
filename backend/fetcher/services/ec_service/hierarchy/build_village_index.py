"""Village -> SRO index built from the cached SRO village lists (never scrapes)."""
import json
import os

from ..paths import VILLAGE_CACHE_DIR
from .get_hierarchy import get_hierarchy
from .name_key import _name_key
from .tamil_key import _tamil_key
from .village_cache_path import _village_cache_path

_village_index: list[dict] | None = None
_village_index_files = -1


def _indexed_village_count() -> int:
    return len(_village_index or [])


def _sro_villages(path: str) -> list[dict]:
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return []


def _build_village_index() -> list[dict]:
    """One row per cached village, rebuilt only when the number of cached SRO lists changes."""
    global _village_index, _village_index_files
    files = os.listdir(VILLAGE_CACHE_DIR) if os.path.isdir(VILLAGE_CACHE_DIR) else []
    if _village_index is not None and len(files) == _village_index_files:
        return _village_index
    index = []
    for zone_code, zone in get_hierarchy().items():
        for district_code, district in zone.get("districts", {}).items():
            for sro_code, sro in district.get("sros", {}).items():
                path = _village_cache_path(zone_code, district_code, sro_code)
                if not os.path.exists(path):
                    continue
                for v in _sro_villages(path):
                    label = v.get("label", "")
                    index.append({
                        "zone_code": zone_code, "zone": zone.get("label", ""),
                        "district_code": district_code, "district": district.get("label", ""),
                        "sro_code": sro_code, "sro": sro.get("label", ""),
                        "village_code": v.get("value", ""), "village": label,
                        "_key": _name_key(label), "_tkey": _tamil_key(label),
                    })
    _village_index, _village_index_files = index, len(files)
    return index
