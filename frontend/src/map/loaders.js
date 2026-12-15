// View-driven loading of village outlines, survey polygons and TASMAC points. Each loader fetches a margin around
// the view and skips the request while the view stays inside it. Starting a new request cancels the one in flight,
// so a fast pan never queues stale requests and an old answer can never overwrite a newer one.
import { DS } from "../lib/dataSource.js";
import { isAbort } from "../lib/api.js";
import { fmtIN, kmText, plural } from "../lib/format.js";
import { HINT, useStore } from "../store/useStore.js";
import { EMPTY, SURVEY_MIN_ZOOM, SURVEY_DETAIL_ZOOM, SURVEY_LABEL_ZOOM, TASMAC_MIN_ZOOM } from "./layers.js";

const DISTRICT_ZOOM = 9; // below this, district outlines replace village outlines
const WORLD = [-180, -90, 180, 90];

const viewOf = (map) => {
  const b = map.getBounds();
  return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
};
const inside = (view, box) => view[0] >= box[0] && view[1] >= box[1] && view[2] <= box[2] && view[3] <= box[3];
const padded = (view, f) => {
  const px = (view[2] - view[0]) * f,
    py = (view[3] - view[1]) * f;
  return [view[0] - px, view[1] - py, view[2] + px, view[3] + py];
};

/** one cancellable request slot: run(fn) aborts the previous call and resolves to undefined when superseded */
function latest() {
  let ctl = null;
  return {
    async run(fn) {
      ctl?.abort();
      const mine = (ctl = new AbortController());
      try {
        const out = await fn(mine.signal);
        return mine.signal.aborted ? undefined : out;
      } catch (e) {
        if (mine.signal.aborted || isAbort(e)) return undefined;
        throw e;
      }
    },
    abort: () => ctl?.abort(),
  };
}

export function createLoaders(map) {
  const st = () => useStore.getState();
  const setBoth = (a, b, fc) => {
    map.getSource(a).setData(fc);
    map.getSource(b).setData(fc);
  };

  const villages = latest();
  let vLoaded = null;
  async function loadVillages() {
    const view = viewOf(map),
      z = map.getZoom();
    const level = z < DISTRICT_ZOOM ? "district" : "village";
    if (vLoaded && vLoaded.level === level && inside(view, vLoaded.box)) return;
    const box = padded(view, 0.6);
    try {
      const fc = await villages.run((signal) => DS.villagesInView(box, z, { signal }));
      if (!fc) return;
      vLoaded = { box: level === "district" ? WORLD : box, level };
      setBoth("villages", "village-labels", fc);
    } catch (e) {
      console.warn("villages", e);
    }
  }

  const surveys = latest();
  let sLoaded = null;
  async function loadSurveys() {
    const z = map.getZoom();
    if (z < SURVEY_MIN_ZOOM) {
      surveys.abort();
      sLoaded = null;
      setBoth("surveys", "survey-labels", EMPTY);
      st().setHint(HINT.zoomIn);
      return;
    }
    st().setHint(z < SURVEY_LABEL_ZOOM ? HINT.zoomForNumbers : HINT.click);
    const view = viewOf(map);
    // zoomed-out data has lighter outlines, so crossing into the detailed zoom reloads
    const detail = z >= SURVEY_DETAIL_ZOOM;
    if (sLoaded && !sLoaded.truncated && sLoaded.detail === detail && inside(view, sLoaded.box)) return;
    const box = padded(view, detail ? 0.5 : 0.12); // far more plots per screen when zoomed out: smaller margin
    st().setStatus("Loading survey plots…");
    try {
      const fc = await surveys.run((signal) => DS.parcelsInView(box, { signal }));
      if (!fc) return;
      sLoaded = { box, truncated: fc.truncated, detail };
      setBoth("surveys", "survey-labels", fc);
      const n = fc.features.length;
      st().setStatus(`${fmtIN(n)} survey ${plural(n, "plot", "plots")} in view${fc.truncated ? " (zoom in to see all)" : ""}`);
    } catch (e) {
      st().setStatus(`Survey plots could not be loaded: ${e.message}`);
    }
  }

  const tasmac = latest();
  let tasmacBox = null;
  async function loadTasmac() {
    if (!map.getSource("tasmac-link-labels")) return; // the TASMAC layers failed to build
    if (map.getZoom() < TASMAC_MIN_ZOOM) {
      tasmac.abort();
      if (tasmacBox) {
        tasmacBox = null;
        setBoth("tasmac", "tasmac-labels", EMPTY);
      }
      return;
    }
    const view = viewOf(map);
    if (tasmacBox && inside(view, tasmacBox)) return;
    const box = padded(view, 0.5);
    try {
      const fc = await tasmac.run((signal) => DS.tasmacInView(box, { signal }));
      if (!fc) return;
      tasmacBox = fc.truncated ? null : box; // too many for one request: ask again after the next move
      setBoth("tasmac", "tasmac-labels", fc);
    } catch (e) {
      console.warn("tasmac layer", e);
    }
  }

  return {
    loadVillages,
    loadSurveys,
    loadTasmac,
    all: () => {
      loadVillages();
      loadSurveys();
      loadTasmac();
    },
    dispose: () => [villages, surveys, tasmac].forEach((r) => r.abort()),
  };
}

/** Dashed line from the plot boundary to the nearest operating TASMAC shop, with its distance; null clears it. */
export function drawTasmacLink(map, t) {
  if (!map.getSource("tasmac-link-labels")) return;
  const n = t && t.status === "ok" ? t.nearest : null;
  const feats = [],
    line = [];
  if (n) {
    feats.push({ type: "Feature", properties: { no: n.no }, geometry: { type: "Point", coordinates: [n.lon, n.lat] } });
    if (n.link) {
      const ln = {
        type: "Feature",
        properties: { d: kmText(n.distance_m) },
        geometry: { type: "LineString", coordinates: n.link },
      };
      feats.push(ln);
      line.push(ln);
    }
  }
  map.getSource("tasmac-link").setData({ type: "FeatureCollection", features: feats });
  map.getSource("tasmac-link-labels").setData({ type: "FeatureCollection", features: line });
}
