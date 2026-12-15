"""choose_option: select a dropdown entry by value, variant, label or fuzzy name."""
import difflib

from core.errors import FetchError

from .name_key import _name_key
from .options import _options


def _same_base(a: str, b: str) -> bool:
    return a.split("/")[0].lstrip("0") == b.split("/")[0].lstrip("0")


def choose_option(select_locator, value: str, label: str, what: str) -> None:
    """Select by the harvested value, then a '14' ~ '14/Y' variant, then the label, then a close spelling."""
    opts = _options(select_locator)
    values = [v for v, _ in opts]
    if value in values:
        select_locator.select_option(value=value)
        return
    if value.split("/")[0].lstrip("0"):
        hit = next((v for v in values if v and _same_base(v, value)), None)
        if hit:
            select_locator.select_option(value=hit)
            return
    want = label.strip().lower()
    if label:
        hit = (next((v for v, t in opts if v and t.strip().lower() == want), None)
               or next((v for v, t in opts if v and want in t.strip().lower()), None))
        if not hit:
            # TNGIS and eservices spell some villages differently (Vilathuppatti / Vilathuppatty).
            keys = {_name_key(t): v for v, t in opts if v}
            close = difflib.get_close_matches(_name_key(label), list(keys), n=1, cutoff=0.8)
            hit = keys[close[0]] if close else None
        if hit:
            select_locator.select_option(value=hit)
            return
    sample = ", ".join(f"{v}={t}" for v, t in opts[:8])
    raise FetchError(f"{what} '{label or value}' (code {value}) is not in the portal's list now. "
                     f"Portal shows: {sample} …", 400)
