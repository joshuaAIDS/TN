from urllib.parse import urlparse

from core.config import TNREGINET_PROXY_ORIGIN

from .config import PORTAL_HOST
from .without_query import _without_query


def _watch_bypass(page) -> None:
    """Log (up to 10) requests that skip the configured TNREGINET proxy."""
    if not TNREGINET_PROXY_ORIGIN:
        return
    reported: set[str] = set()

    def on_request(request):
        if urlparse(request.url).hostname != PORTAL_HOST or len(reported) >= 10:
            return
        target = _without_query(request.url)
        if target not in reported:
            reported.add(target)
            print(f"[ec] WARNING request bypassed the proxy and went direct: {target}", flush=True)

    page.on("request", on_request)
