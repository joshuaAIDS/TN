from ..form.wait_not_busy import _wait_not_busy
from ..form.pick_date import _pick_date
from ..portal_selectors import END_DATE_INPUT, START_DATE_INPUT
from ..result.clamp import _clamp
from .detach_dialog import _detach_dialog
from .fresh_captcha import _fresh_captcha_b64


def _availability_retry_response(page, state: dict, on_dialog, avail, s0, e0) -> dict:
    """Clamp dates outside TNREGINET's data-availability range, re-fill them and ask for a new captcha."""
    _detach_dialog(page, on_dialog)
    s1, e1 = _clamp(s0, e0, avail)
    state["ec_dates"] = (s1, e1)
    _wait_not_busy(page)
    try:
        _pick_date(page, START_DATE_INPUT, s1)
        _pick_date(page, END_DATE_INPUT, e1)
    except Exception as e:
        print(f"[ec] could not re-fill dates: {e}", flush=True)
    new_captcha = _fresh_captcha_b64(page, clear_first=True)
    return {
        "status": "retry",
        "message": (f"tnreginet.gov.in has EC data for this village only from {avail[0]:%d-%b-%Y} "
                    f"to {avail[1]:%d-%b-%Y}. The dates are now {s1:%d-%b-%Y} to {e1:%d-%b-%Y}. "
                    f"Type the new captcha and submit again."),
        "captcha_image_base64": new_captcha,
        "ec_start_date": s1.isoformat(), "ec_end_date": e1.isoformat(),
    }
