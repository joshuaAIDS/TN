from difflib import SequenceMatcher

from core.errors import FetchError
from services.tamil import has_tamil

from .build_village_index import _build_village_index, _indexed_village_count
from .name_key import _name_key
from .tamil_key import _tamil_key


def find_village(name: str, district_hint: str = "", limit: int = 8) -> dict:
    """Cached villages whose name sounds like `name`, best first, with zone / district / SRO codes."""
    keyf, field = (_tamil_key, "_tkey") if has_tamil(name) else (_name_key, "_key")
    key = keyf(name)
    if len(key) < 3:
        raise FetchError("name must have at least 3 letters", 400)
    hint = keyf(district_hint)
    district_keys: dict[str, str] = {}
    scored = []
    for row in _build_village_index():
        score = SequenceMatcher(None, key, row[field]).ratio()
        if score < 0.75:
            continue
        dkey = district_keys.get(row["district"])
        if dkey is None:
            dkey = district_keys[row["district"]] = keyf(row["district"])
        in_district = bool(hint) and (dkey.startswith(hint[:6]) or hint.startswith(dkey[:6]))
        scored.append((score + (0.1 if in_district else 0), score, in_district, row))
    scored.sort(key=lambda x: x[0], reverse=True)
    matches = [{**{k: v for k, v in r.items() if k not in ("_key", "_tkey")}, "score": round(sc, 3),
                "in_hint_district": ind}
               for _, sc, ind, r in scored[:limit]]
    return {"query": name, "district_hint": district_hint, "matches": matches,
            "indexed_villages": _indexed_village_count()}
