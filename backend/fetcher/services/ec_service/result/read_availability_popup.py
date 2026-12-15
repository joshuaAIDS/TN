import re

from .page_text import _body_text
from .parse_portal_date import _parse_portal_date
from .patterns import _AVAIL_RE

_OK_RE = re.compile(r"^\s*ok\s*$", re.I)


def _dismiss_ok(page) -> None:
    try:
        page.get_by_role("button", name=_OK_RE).first.click(timeout=3000)
    except Exception:
        try:
            page.get_by_text(_OK_RE).first.click(timeout=2000)
        except Exception:
            page.keyboard.press("Enter")


def _read_availability_popup(page, text: str | None = None):
    """(from, to) of a 'Data Availability Period for Village ...' box, pressing its Ok; else None."""
    m = _AVAIL_RE.search(_body_text(page) if text is None else text)
    if not m:
        return None
    try:
        a, b = _parse_portal_date(m.group(3)), _parse_portal_date(m.group(4))
    except ValueError:
        return None
    print(f"[ec] TNREGINET data for {m.group(1)} ({m.group(2)} SRO): {a} to {b}", flush=True)
    _dismiss_ok(page)
    page.wait_for_timeout(600)
    return a, b
