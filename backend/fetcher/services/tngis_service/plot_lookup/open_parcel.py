from ..browser.wait_text import _wait_text
from ..parse.panel_text import _panel_text
from ..state import S
from ..viewer.map_ready import _map_ready
from ..viewer.my_location import _via_my_location


_CENTRE_JS = """([lat, lon]) => {
  const m = window.__pcMap; if (!m) return null;
  if (m.kind === 'leaflet') {
    m.map.setView([lat, lon], 19, {animate: false});
    const p = m.map.latLngToContainerPoint([lat, lon]); const r = m.map.getContainer().getBoundingClientRect();
    return {x: r.left + p.x, y: r.top + p.y};
  }
  const view = m.map.getView(); const proj = view.getProjection().getCode();
  let c = [lon, lat];
  if (proj !== 'EPSG:4326' && window.ol && ol.proj) c = ol.proj.fromLonLat([lon, lat], proj);
  else if (proj === 'EPSG:3857') { const x = lon * 20037508.34 / 180; let y = Math.log(Math.tan((90 + lat) * Math.PI / 360)) / (Math.PI / 180); c = [x, y * 20037508.34 / 180]; }
  view.setCenter(c); view.setZoom(19); m.map.renderSync && m.map.renderSync();
  const px = m.map.getPixelFromCoordinate(c); const r = m.map.getTargetElement().getBoundingClientRect();
  return px ? {x: r.left + px[0], y: r.top + px[1]} : null;
}"""


def _open_parcel(page, lat, lon):
    """Step 1: the 'Land Parcel Information' text (map click, else the viewer's 'my location' button)."""
    info_text = ""
    if lat is not None and lon is not None and S.get("map_mode") != "locate" and _map_ready(page):
        pt = page.evaluate(_CENTRE_JS, [float(lat), float(lon)])
        page.wait_for_timeout(2500)                      # let the tiles / parcels draw
        if pt:
            page.mouse.click(pt["x"], pt["y"])
            if _wait_text(page, "Land Parcel Information", 15000):
                info_text = _panel_text(page, "Land Parcel Information", ["Survey", "District"])
                S["map_hint"] = "map"
    if not info_text and lat is not None:
        info_text = _via_my_location(page)              # fallback: the viewer's own "my location" button
        if info_text:
            S["map_mode"] = "locate"
            S["map_hint"] = "locate"                    # next time, don't spend time looking for the map object
    return info_text
