import re
import time

from ..state import S

MAX_CAPTURED = 20
MIN_BYTES = 5000

# Map tiles are images too: never keep them (z/x/y paths, /tile/ or /tiles/ paths, WMTS GetTile requests).
_TILE = re.compile(r"/tiles?/|/\d+/\d+/\d+\.(png|jpe?g|webp)\b|[?&]request=gettile\b", re.I)
_LOGIN = re.compile(r"log\s*in|signin|sign-in|authenticat", re.I)


def capture_on() -> None:
    """Start keeping the files the viewer downloads (call just before the click that opens one)."""
    S["captured"].clear()
    S["capturing"] = True


def capture_off() -> None:
    S["capturing"] = False


def wait_for_capture(page, timeout_ms: int, step_ms: int = 250) -> bool:
    """Wait until a file has been captured, at most timeout_ms. True if one arrived."""
    waited = 0
    while waited < timeout_ms:
        if S["captured"]:
            page.wait_for_timeout(300)                  # a larger copy of the same view may follow at once
            return True
        page.wait_for_timeout(step_ms)
        waited += step_ms
    return bool(S["captured"])


def _note_login(resp) -> None:
    """Remember the status of the viewer's own login request, so a login is confirmed as soon as it answers."""
    try:
        if resp.request.method == "POST" and _LOGIN.search(resp.url) and "captcha" not in resp.url.lower():
            S["login_resp"] = (resp.status, time.time())
    except Exception:
        pass


def _capture(resp) -> None:
    """Keep the PDFs and images the viewer downloads (FMB sketch, Patta view), newest MAX_CAPTURED only.

    Only while a step is waiting for a file (capture_on): reading every response body would copy each map tile
    from the browser into Python and slow the whole viewer down.
    """
    _note_login(resp)
    if not S.get("capturing"):
        return
    try:
        ct = (resp.headers.get("content-type") or "").lower()
        if resp.status != 200 or not (ct.startswith("application/pdf") or ct.startswith("image/")):
            return
        url = resp.url
        if "captcha" in url.lower() or _TILE.search(url):
            return
        size = resp.headers.get("content-length")
        if size and size.isdigit() and int(size) <= MIN_BYTES:
            return                                      # small icons: skip without reading the body
        body = resp.body()
        if len(body) > MIN_BYTES:
            captured = S["captured"]
            captured.pop(url, None)
            captured[url] = (ct, body, time.time())
            while len(captured) > MAX_CAPTURED:
                captured.pop(next(iter(captured)))
    except Exception:
        pass
