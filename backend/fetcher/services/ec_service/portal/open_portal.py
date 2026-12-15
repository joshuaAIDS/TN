from urllib.parse import urlparse

from core.config import TNREGINET_PROXY_ORIGIN

from .config import ORIGIN_MODE, TNREGINET_HOME_URL
from .watch_bypass import _watch_bypass
from .without_query import _without_query


def _open_portal(page, purpose: str) -> None:
    _watch_bypass(page)
    print(f"[ec] {purpose}: opening {TNREGINET_HOME_URL} ({ORIGIN_MODE})", flush=True)
    try:
        response = page.goto(TNREGINET_HOME_URL, timeout=90000)
    except Exception as e:
        reason = str(e).splitlines()[0] if str(e) else type(e).__name__
        print(f"[ec] {purpose}: navigation failed: {type(e).__name__}: {reason}", flush=True)
        raise
    status = response.status if response else None
    landed_host = urlparse(page.url).hostname
    print(f"[ec] {purpose}: landed on {_without_query(page.url)} status={status}", flush=True)
    if status is not None and status >= 400:
        print(f"[ec] WARNING {purpose}: portal responded HTTP {status}", flush=True)
    if TNREGINET_PROXY_ORIGIN and landed_host != urlparse(TNREGINET_PROXY_ORIGIN).hostname:
        print(f"[ec] WARNING {purpose}: left the proxy, now on {landed_host}", flush=True)
