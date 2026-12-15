from ..browser.click_text import _click_text
from ..config import MAP_URL, MAP_WAIT_S
from ..state import S
from .map_ready import _map_ready

KNOWN_MAP_WAIT_S = 20   # the map object was found before: it is only loading, so wait for it longer


def map_wait_s(hint) -> float:
    """How long to look for the map object: long when it was found before, short when unknown, none when the
    viewer is reached through 'my location' anyway."""
    return {"map": KNOWN_MAP_WAIT_S, "locate": 0}.get(hint, MAP_WAIT_S)


def _open_viewer(page):
    """Get to the map page after login without reloading it, because a reload can drop the GI Viewer login."""
    on_map_page = "map-viewer" in (page.url or "")
    if on_map_page and S.get("map_mode") == "locate":
        return                                          # the map object is hidden here; "my location" works
    if _map_ready(page):
        return
    if "map-viewer" not in (page.url or ""):
        if not _click_text(page, "Launch Viewer") and MAP_URL.startswith("http"):
            page.goto(MAP_URL, timeout=60000, wait_until="domcontentloaded")
    polls = int(map_wait_s(S.get("map_hint")) * 1000 / 250)
    for _ in range(polls):
        page.wait_for_timeout(250)
        if _map_ready(page):
            S["map_hint"] = "map"
            print(f"[tngis] map found ({page.evaluate('() => window.__pcMap && window.__pcMap.kind')})", flush=True)
            return
    print(f"[tngis] map object not found on {page.url} – will use the viewer's 'my location' button", flush=True)
