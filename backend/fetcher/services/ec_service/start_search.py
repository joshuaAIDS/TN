import base64
from datetime import date

from core.errors import FetchError

from .form.fill_document_search import _fill_document_search
from .form.fill_survey_style_search import _fill_survey_style_search
from .form.open_ec_form import _open_ec_form
from .form.select_search_mode import _select_search_mode
from .portal_selectors import CAPTCHA_IMAGE


def start_search(state: dict, payload: dict) -> dict:
    search_mode = payload.get("search_mode", "survey")

    page = _open_ec_form(state)

    try:
        _select_search_mode(page, search_mode)

        if search_mode == "document":
            _fill_document_search(page, payload)
        else:
            _fill_survey_style_search(page, payload, include_plot_flat=(search_mode == "plot_flat"))
            try:
                state["ec_dates"] = (date.fromisoformat(payload["ec_start_date"]),
                                     date.fromisoformat(payload["ec_end_date"]))
            except Exception:
                pass

        captcha_locator = page.locator(CAPTCHA_IMAGE)
        captcha_locator.wait_for(state="visible", timeout=15000)
        captcha_bytes = captcha_locator.screenshot()
    except FetchError:
        raise
    except Exception as e:
        raise FetchError(f"tnreginet.gov.in: could not fill the EC search form: {e}", 500)

    out = {"captcha_image_base64": base64.b64encode(captcha_bytes).decode("utf-8")}
    if "parent_surveys" in payload:
        out["parent_surveys"] = payload["parent_surveys"]
    if state.get("ec_dates"):
        out["ec_start_date"], out["ec_end_date"] = (d.isoformat() for d in state["ec_dates"])
    return out
