import re

from ..browser.capture import capture_off, capture_on
from ..browser.click_text import _click_text
from ..browser.debug import _debug
from ..files.save_view import _save_view
from ..parse.visible_lines import _visible_lines
from ..state import S


def _read_gvalue(page, out):
    """Step 4: the text that appears after clicking G-Value, and any PDF or image it opens."""
    before = set(_visible_lines(page))
    capture_on()
    try:
        _gvalue_steps(page, out, before)
    finally:
        capture_off()


def _gvalue_steps(page, out, before):
    if _click_text(page, "G-Value", exact=True) or _click_text(page, "Guideline", exact=False):
        new = []
        for _ in range(20):
            page.wait_for_timeout(500)
            new = [l for l in _visible_lines(page) if l not in before]
            if any(re.search(r"\d", l) for l in new) and len(new) >= 2:
                page.wait_for_timeout(1000)               # let the rest of the table fill
                new = [l for l in _visible_lines(page) if l not in before]
                break
        out["guideline_text"] = "\n".join(new)[:1500]
        if S["captured"]:
            out["guideline_file"] = _save_view(page, "gvalue")
        print(f"[tngis] G-Value: {len(new)} new line(s) on screen{' + a file' if out.get('guideline_file') else ''}; "
              f"first: {new[:4]!r}", flush=True)
        if not new and not out.get("guideline_file"):
            out["guideline_error"] = f"The GI Viewer's G-Value showed nothing readable. Debug: {_debug('gvalue')}"
    else:
        print("[tngis] G-Value icon not found", flush=True)
        out["guideline_error"] = "The G-Value icon was not found in the GI Viewer."
