from ..browser.wait_text import _wait_text
from ..parse.panel_text import _panel_text


_MAP_BOX_JS = r"""() => {
  // the map area: the biggest visible canvas / map viewport
  let best = null;
  for (const el of document.querySelectorAll('.ol-viewport, .leaflet-container, canvas, .map, #map')) {
    if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') continue;
    const r = el.getBoundingClientRect(); const a = r.width * r.height;
    if (r.width > 300 && r.height > 300 && (!best || a > best.a)) best = {a, x: r.left + r.width / 2, y: r.top + r.height / 2};
  } return best; }"""


def _via_my_location(page):
    """Press the viewer's 'my location' button (location = the plot), wait for it to zoom, click the map centre."""
    hit = False
    for sel in ("[title*='location' i]", "[aria-label*='location' i]", "[title*='locate' i]", "[aria-label*='locate' i]",
                "[title*='current' i]", "[title*='gps' i]", "[data-original-title*='location' i]",
                ".ol-geolocate, .geolocate, .locate, #locate, .fa-crosshairs, .bi-crosshair, .fa-location-crosshairs",
                "[class*='locat' i], [class*='gps' i], [class*='crosshair' i], [id*='locat' i], [id*='gps' i]",
                "i:text-is('my_location'), i:text-is('gps_fixed'), span:text-is('my_location'), span:text-is('gps_fixed')"):
        try:
            loc = page.locator(sel)
            for i in range(min(loc.count(), 4)):
                if loc.nth(i).is_visible():
                    loc.nth(i).click(timeout=3000)
                    hit = True
                    break
        except Exception:
            continue
        if hit:
            break
    if not hit:
        print("[tngis] 'my location' button not found", flush=True)
        return ""
    print("[tngis] used the viewer's 'my location' button", flush=True)
    page.wait_for_timeout(5000)                         # zoom animation + parcels drawing
    box = page.evaluate(_MAP_BOX_JS)
    if not box:
        return ""
    page.mouse.click(box["x"], box["y"])
    if _wait_text(page, "Land Parcel Information", 15000):
        return _panel_text(page, "Land Parcel Information", ["Survey", "District"])
    return ""
