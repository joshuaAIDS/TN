import time

from core.errors import FetchError
from services import a_register_service

from ..browser.debug import _debug
from ..browser.ensure_browser import _ensure_browser
from ..facilities.read_facilities import _read_facilities
from ..files.status_info import _status
from ..login.login_form_open import _login_form_open
from ..login.session_lost import _session_lost
from ..parse.parse_info import _parse_info
from ..state import S
from ..viewer.close_popups import _close_popups
from ..viewer.map_ready import _map_ready
from ..viewer.open_viewer import _open_viewer
from .open_parcel import _open_parcel
from .read_fmb import _read_fmb
from .read_gvalue import _read_gvalue
from .read_patta import _read_patta
from .set_location import _set_location


def _laps(t0: float):
    """lap(name) prints the time of each lookup step, to see which one is slow."""
    last = [t0]

    def lap(name: str) -> None:
        now = time.time()
        print(f"[tngis] {name}: {now - last[0]:.1f} s (total {now - t0:.1f} s)", flush=True)
        last[0] = now
    return lap


def lookup(payload: dict) -> dict:
    """Parcel information, Patta, FMB, guideline value and nearby facilities for one plot from the GI Viewer."""
    if not S["logged_in"]:
        return {"status": "need_login", **_status()}
    page = _ensure_browser()
    S["captured"].clear()
    S["last_used"] = t0 = time.time()
    lat, lon = payload.get("lat"), payload.get("lon")
    print(f"[tngis] lookup survey {payload.get('survey_no')!r} at {lat},{lon}", flush=True)
    _set_location(page, lat, lon)
    _open_viewer(page)
    if _session_lost(page):
        S["logged_in"] = False
        return {"status": "need_login", "message": "The GI Viewer login has expired. Log in again (one captcha).", **_status()}

    _close_popups(page)

    info_text = _open_parcel(page, lat, lon)
    if not info_text:
        if _login_form_open(page):
            S["logged_in"] = False
            return {"status": "need_login", "message": "The GI Viewer is asking to log in again.", **_status()}
        why = "the GI Viewer map was not found on the page" if not _map_ready(page) else "no 'Land Parcel Information' box appeared after clicking the plot"
        raise FetchError(f"Could not open this plot in the GI Viewer ({why}). Debug screenshot: {_debug('no_parcel_popup')}", 502)
    info = _parse_info(info_text)
    want = str(payload.get("survey_no") or "").strip().upper()
    if want and info.get("survey") and info["survey"].upper().split("/")[0] != want.split("/")[0]:
        print(f"[tngis] clicked parcel is survey {info.get('survey')!r}, expected {want!r}", flush=True)
        info["survey_mismatch"] = True

    out = {"status": "success", "info": info, "source": "TNGIS Tamil Nilam – GI Viewer", "when": time.time()}

    lap = _laps(t0)
    lap("parcel")
    _read_patta(page, out)
    lap("patta")
    if out.get("patta_error") and _login_form_open(page):
        # a kept (restored) login can open the map but not the records: ask for the captcha again
        S["logged_in"] = False
        return {"status": "need_login", "message": "The GI Viewer is asking to log in again.", **_status()}
    _read_fmb(page, out)
    lap("fmb")
    _read_gvalue(page, out)
    lap("g-value")
    try:
        out["facilities"] = _read_facilities(page)
    except Exception as e:  # noqa: BLE001
        out["facilities_error"] = f"The GI Viewer's N-Facility list could not be read: {e}"
        print(f"[tngis] N-Facility failed: {e}", flush=True)
    lap("facilities")
    S["last_used"] = time.time()

    joined = " ".join([out.get("land_details_text", ""), " ".join(" ".join(r) for r in out.get("land_details_rows", []))])
    out["land"] = a_register_service.classify(joined)
    print(f"[tngis] ULPIN {info.get('ulpin')!r} survey {info.get('survey')}/{info.get('subdiv')} · "
          f"owners {len(out.get('owners', []))} · fmb {'yes' if out.get('fmb') else 'no'}", flush=True)
    return out
