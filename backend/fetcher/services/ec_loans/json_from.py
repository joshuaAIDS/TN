"""Turn an AI reply into EC entries."""
import json
import re

from core.errors import FetchError

from .patterns import DOC_RE

_FIELDS = ("doc_no", "date", "nature", "executant", "claimant", "amount")


def entries_from(items: list) -> list[dict]:
    """Keep entries that have a document number, with every field as a string."""
    out = []
    for e in items or []:
        if not isinstance(e, dict) or not e.get("doc_no"):
            continue
        refs = e.get("refers_to") or []
        if isinstance(refs, str):
            refs = [x.group(0) for x in DOC_RE.finditer(refs)]
        out.append({k: str(e.get(k) or "") for k in _FIELDS} | {"refers_to": [str(x) for x in refs]})
    return out


def json_object(text: str) -> dict:
    """The JSON object in an AI reply, or FetchError(502) when there is none."""
    m = re.search(r"\{.*\}", (text or "").strip(), re.S)
    if not m:
        raise FetchError("The AI reply was not JSON.", 502)
    try:
        obj = json.loads(m.group(0))
    except ValueError:
        raise FetchError("The AI reply was not valid JSON.", 502)
    if not isinstance(obj, dict):
        raise FetchError("The AI reply was not a JSON object.", 502)
    return obj


def _json_from(text: str) -> list[dict]:
    return entries_from(json_object(text).get("entries", []))
