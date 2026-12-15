from ..browser.capture import capture_off, capture_on, wait_for_capture
from ..browser.click_text import _click_text
from ..files.save_view import _save_view


def _read_fmb(page, out):
    """Step 3: FMB. Done as soon as the sketch file arrives (at most 6 s); else a screenshot of the panel."""
    capture_on()
    try:
        if _click_text(page, "FMB", exact=True):
            if not wait_for_capture(page, 6000):
                page.wait_for_timeout(500)              # no file: let the panel finish drawing for the screenshot
            out["fmb"] = _save_view(page, "fmb")
    finally:
        capture_off()
