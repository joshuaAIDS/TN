import re

from ..browser.click_text import _click_text
from ..browser.wait_text import _wait_text
from .facility_rows import _facility_rows
from .js import _FAC_LABELS_JS, _FAC_TEXT_JS
from .known_facilities import KNOWN_FACILITIES


def _read_facilities(page, keep=25):
    """Open N-Facility, click every category, read the nearest few (name, km) of each."""
    if not (_click_text(page, "N-Facility", exact=True) or _click_text(page, "N-Facility")):
        raise RuntimeError("N-Facility icon not found")
    if not _wait_text(page, "Nearby Facilities Information", 15000):
        raise RuntimeError("the Nearby Facilities box did not open")
    page.wait_for_timeout(1200)
    labels = page.evaluate(_FAC_LABELS_JS)
    use_marks = bool(labels)
    if not labels:
        labels = KNOWN_FACILITIES
    print(f"[tngis] N-Facility: {len(labels)} categories", flush=True)
    result, last_rows = {}, None
    for i, label in enumerate(labels):
        try:
            if use_marks:     # clicking the picture works even when the carousel has scrolled it away
                page.locator(f"[data-pc-fac='{i}']").first.evaluate("e => (e.querySelector('img') || e).click()")
            elif not _click_text(page, label, exact=True):
                continue
        except Exception:
            continue
        rows = []
        want = re.sub(r"\s+", " ", label).lower()
        for _ in range(16):
            page.wait_for_timeout(500)
            txt = page.evaluate(_FAC_TEXT_JS)
            heading_ok = f"({want})" in re.sub(r"\s+", " ", txt).lower()
            rows = _facility_rows(txt)
            if rows and (heading_ok or rows != last_rows):
                break
            if heading_ok and "no record" in txt.lower():
                rows = []
                break
        if rows and rows != last_rows:
            result[label] = rows[:keep]
            last_rows = rows
        else:
            result[label] = []
    found = sum(1 for v in result.values() if v)
    print(f"[tngis] N-Facility: read {found} of {len(labels)} categories", flush=True)
    return result
