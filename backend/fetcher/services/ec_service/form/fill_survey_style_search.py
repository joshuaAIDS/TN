from datetime import date

from core.errors import FetchError

from ..portal_selectors import (
    ADD_BUTTON, ADD_FLAT_BUTTON, ADD_PLOT_BUTTON, DISTRICT_SELECT, END_DATE_INPUT,
    FLAT_NO_INPUT, PLOT_NO_INPUT, SRO_SELECT, START_DATE_INPUT, SUBDIVISION_NO_INPUT,
    SURVEY_NO_INPUT, VILLAGE_SELECT, ZONE_SELECT,
)
from ..result.clamp import _clamp
from ..result.read_availability_popup import _read_availability_popup
from .add_parent_surveys import _add_parent_surveys
from .ensure_dates import _ensure_dates
from .pick_date import _pick_date
from .select_field import _select_or_raise


def _pick_dates(page, start_date: date, end_date: date) -> None:
    _pick_date(page, START_DATE_INPUT, start_date)
    _pick_date(page, END_DATE_INPUT, end_date)


def _fill_optional(page, value: str, box: str, button: str | None, what: str) -> None:
    if not value:
        return
    try:
        page.locator(box).fill(value, timeout=3000)
        if button:
            page.locator(button).click(timeout=3000)
    except Exception:
        print(f"[ec] {what} field not found on the form; continuing without it", flush=True)


def _fill_survey_style_search(page, payload: dict, include_plot_flat: bool) -> None:
    """Zone, District, SRO, Village, period and survey rows; Plot/Flat mode adds two optional rows."""
    zone = payload.get("zone", "")
    district = payload.get("district", "")
    sro = payload.get("sro", "")
    village = payload.get("village", "")
    if not all([zone, district, sro, village]):
        raise FetchError("zone, district, sro, and village are all required", 400)

    try:
        start_date = date.fromisoformat(payload["ec_start_date"])
        end_date = date.fromisoformat(payload["ec_end_date"])
    except (KeyError, ValueError) as e:
        raise FetchError(f"Invalid date fields: {e}", 400)

    _select_or_raise(page, ZONE_SELECT, payload.get("zone_code", ""), zone, "zone")
    _select_or_raise(page, DISTRICT_SELECT, payload.get("district_code", ""), district, "district")
    _select_or_raise(page, SRO_SELECT, payload.get("sro_code", ""), sro, "SRO")
    _pick_dates(page, start_date, end_date)
    _select_or_raise(page, VILLAGE_SELECT, payload.get("village_code", ""), village, "village")

    page.locator(SURVEY_NO_INPUT).fill(payload.get("survey_no", ""))
    _fill_optional(page, payload.get("sub_division", ""), SUBDIVISION_NO_INPUT, None, "Subdivision No.")

    # Selecting the village posts back and can clear the dates filled before it.
    _pick_dates(page, start_date, end_date)

    page.locator(ADD_BUTTON).click()
    page.wait_for_timeout(800)
    avail = _read_availability_popup(page)
    if avail:
        start_date, end_date = _clamp(start_date, end_date, avail)
        payload["ec_start_date"], payload["ec_end_date"] = start_date.isoformat(), end_date.isoformat()
        _pick_dates(page, start_date, end_date)
    if payload.get("include_parent_surveys", True):
        payload["parent_surveys"] = _add_parent_surveys(page, payload.get("survey_no", ""),
                                                        payload.get("sub_division", ""))
    # The Add button has been seen to clear the end date.
    _ensure_dates(page, start_date, end_date)

    if include_plot_flat:
        _fill_optional(page, payload.get("plot_no", ""), PLOT_NO_INPUT, ADD_PLOT_BUTTON, "Plot No.")
        _fill_optional(page, payload.get("flat_no", ""), FLAT_NO_INPUT, ADD_FLAT_BUTTON, "Flat No.")
