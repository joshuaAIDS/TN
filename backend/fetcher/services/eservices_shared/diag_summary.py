"""diag_summary: last few browser diagnostics for error messages."""
from .rate_state import _diag


def diag_summary(page_or_frame, n: int = 4) -> str:
    """The last n browser log lines of this page's context."""
    page = getattr(page_or_frame, "page", None) or page_or_frame
    try:
        log = _diag.get(id(page.context), [])
    except Exception:
        return ""
    return "; ".join(log[-n:])
