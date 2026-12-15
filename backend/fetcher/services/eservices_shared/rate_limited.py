"""rate_limited: has this browser context seen an HTTP 429?"""
from .rate_state import _rate_hits


def rate_limited(page_or_frame) -> bool:
    page = getattr(page_or_frame, "page", None) or page_or_frame
    try:
        return _rate_hits.get(id(page.context), 0) > 0
    except Exception:
        return False
