_FIND_MAP_JS = """() => {
  const shown0 = el => { if (!el || el.offsetParent === null) return false; const r = el.getBoundingClientRect(); return r.width > 200 && r.height > 200; };
  if (window.__pcHookLate && !window.__pcOlMap && !window.__pcLeafletMap) window.__pcHookLate();
  if (window.__pcOlMap && shown0(window.__pcOlMap.getTargetElement())) { window.__pcMap = {kind: 'ol', map: window.__pcOlMap}; return 'ol'; }
  if (window.__pcLeafletMap && shown0(window.__pcLeafletMap.getContainer())) { window.__pcMap = {kind: 'leaflet', map: window.__pcLeafletMap}; return 'leaflet'; }
  // or a map object in a global variable (OpenLayers: getView; Leaflet: setView)
  for (const k of Object.keys(window)) {
    let v; try { v = window[k]; } catch (e) { continue; }
    if (!v || typeof v !== 'object') continue;
    try {
      if (typeof v.getView === 'function' && typeof v.getTargetElement === 'function' && shown0(v.getTargetElement())) { window.__pcMap = {kind: 'ol', map: v}; return 'ol'; }
      if (typeof v.setView === 'function' && typeof v.getCenter === 'function' && typeof v.latLngToContainerPoint === 'function' && shown0(v.getContainer())) { window.__pcMap = {kind: 'leaflet', map: v}; return 'leaflet'; }
    } catch (e) {}
  }
  return '';
}"""


def _map_ready(page):
    try:
        return bool(page.evaluate(_FIND_MAP_JS))
    except Exception:
        return False
