import re

_LAST_PART = re.compile(r"[^0-9A-Z]*(?:\d+|[A-Z]+)$")


def _parent_subdivisions(sub_division: str) -> list[str]:
    """'1A2' -> ['1A', '1', '']: each parent sub-division, nearest first; '' is the whole survey.

    Mirrors the map server's parcel_store.survey_lineage; tests keep the two in step."""
    sub = re.sub(r"\s+", "", (sub_division or "").upper()).strip("/-")
    out = []
    while sub:
        nxt = _LAST_PART.sub("", sub).rstrip("/-")
        if nxt == sub:
            break
        out.append(nxt)
        sub = nxt
    return out
