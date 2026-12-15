from datetime import date, timedelta

from core.errors import FetchError

from ..portal_selectors import END_DATE_INPUT, START_DATE_INPUT
from .pick_date import _pick_date


def _shown(page, selector: str) -> str:
    try:
        return page.locator(selector).input_value(timeout=3000).strip()
    except Exception:
        return ""


def _ensure_dates(page, start_date: date, end_date: date) -> None:
    """Re-fill either EC date if the form cleared it; TNREGINET sometimes refuses today as the end date."""
    if not _shown(page, START_DATE_INPUT):
        _pick_date(page, START_DATE_INPUT, start_date)
    if not _shown(page, END_DATE_INPUT):
        try:
            _pick_date(page, END_DATE_INPUT, end_date)
        except FetchError:
            _pick_date(page, END_DATE_INPUT, end_date - timedelta(days=1))
    print(f"[ec] dates on form: {_shown(page, START_DATE_INPUT)} -> {_shown(page, END_DATE_INPUT)}", flush=True)
