"""fill_location: pick district, taluk and village on the eservices form."""
from .choose_option import choose_option
from .constants import DISTRICT_SELECT, TALUK_SELECT, VILLAGE_SELECT
from .wait_for_options import wait_for_options

_PICKS = ((DISTRICT_SELECT, "district_code", "district", "district"),
          (TALUK_SELECT, "taluk_code", "taluk", "taluk"),
          (VILLAGE_SELECT, "village_code", "village", "village"))


def fill_location(page, payload: dict) -> None:
    """Pick district, taluk and village on the form, by the map's revenue code, else by name."""
    for sel, code_key, label_key, what in _PICKS:
        loc = page.locator(sel)
        wait_for_options(page, loc, what)
        choose_option(loc, str(payload.get(code_key) or ""), payload.get(label_key) or "", what)
        print(f"[eservices] {what}: picked {loc.input_value()!r} for "
              f"{payload.get(label_key)!r} ({payload.get(code_key)})", flush=True)
