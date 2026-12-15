// MapLibre sources and layers. Every source is added once; the loaders only call setData on it.
export const EMPTY = { type: "FeatureCollection", features: [] };

export const SURVEY_MIN_ZOOM = 13;
export const SURVEY_DETAIL_ZOOM = 14.5; // the server sends lighter outlines below this zoom
export const SURVEY_LABEL_ZOOM = 15.5;
export const TASMAC_MIN_ZOOM = 11;

/** line and fill colours of the map layers, also used for the legend swatches in the tools panel */
export const LAYER_COLORS = {
  village: "#c6ff00",
  district: "#b71c1c",
  survey: "#ff1493",
  corridor: "#ff6d00",
  tasmac: "#7b1fa2",
  surveyLabel: "#d50000",
};

export const BASEMAPS = {
  "Street Map": {
    tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
    attribution: "© OpenStreetMap contributors",
    maxzoom: 19,
  },
  Satellite: {
    tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
    attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
    maxzoom: 19,
  },
  Terrain: {
    tiles: ["https://a.tile.opentopomap.org/{z}/{x}/{y}.png"],
    attribution: "© OpenTopoMap (CC-BY-SA)",
    maxzoom: 17,
  },
  "No Map": null,
};

export const MAP_STYLE = {
  version: 8,
  glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
  sources: {},
  layers: [{ id: "bg", type: "background", paint: { "background-color": "#e9ece8" } }],
};

/** layer ids switched by each "Layers" checkbox */
export const LAYER_GROUPS = {
  village: ["village-line"],
  survey: ["survey-line"],
  labels: ["survey-label", "village-label", "highway-label"],
  tasmac: ["tasmac-dot", "tasmac-label"],
  roads: ["corridor-fill", "corridor-line", "highway-line", "rw-parcel-fill"],
};

export function setBasemap(map, name) {
  if (map.getLayer("basemap")) map.removeLayer("basemap");
  if (map.getSource("basemap")) map.removeSource("basemap");
  const b = BASEMAPS[name];
  if (b) {
    map.addSource("basemap", { type: "raster", tileSize: 256, ...b });
    map.addLayer({ id: "basemap", type: "raster", source: "basemap" }, "village-fill");
  }
}

export function setGroupVisible(map, group, on) {
  (LAYER_GROUPS[group] || []).forEach((id) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  });
}

/** the always-present layers: villages, surveys, selection, labels */
export function addBaseLayers(map) {
  map.addSource("villages", { type: "geojson", data: EMPTY }); // filled for the view by the loaders
  map.addSource("surveys", { type: "geojson", data: EMPTY });
  // labels use separate sources so a font/CDN failure can never hide the boundaries
  map.addSource("survey-labels", { type: "geojson", data: EMPTY });
  map.addSource("village-labels", { type: "geojson", data: EMPTY });
  map.addSource("selected", { type: "geojson", data: EMPTY });

  map.addLayer({
    id: "village-fill",
    type: "fill",
    source: "villages",
    paint: { "fill-color": "#000", "fill-opacity": 0.01 },
  });
  map.addLayer({
    id: "survey-line",
    type: "line",
    source: "surveys",
    minzoom: SURVEY_MIN_ZOOM,
    paint: {
      "line-color": LAYER_COLORS.survey,
      "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.4, 14.5, 0.8, 18, 2.2],
    },
  });
  map.addLayer({
    id: "village-line",
    type: "line",
    source: "villages",
    paint: {
      "line-color": ["case", ["==", ["get", "kind"], "district"], LAYER_COLORS.district, LAYER_COLORS.village],
      // MapLibre only allows "zoom" as the input of a top-level interpolate, so the district test sits in each stop
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        9,
        ["case", ["==", ["get", "kind"], "district"], 2.6, 1],
        14,
        ["case", ["==", ["get", "kind"], "district"], 2.6, 2.5],
        18,
        ["case", ["==", ["get", "kind"], "district"], 2.6, 4.5],
      ],
    },
  });
  map.addLayer({
    id: "selected-fill",
    type: "fill",
    source: "selected",
    paint: { "fill-color": "#00e5ff", "fill-opacity": 0.18 },
  });
  map.addLayer({
    id: "selected-line",
    type: "line",
    source: "selected",
    paint: { "line-color": "#00e5ff", "line-width": 4 },
  });
  map.addLayer({
    id: "survey-label",
    type: "symbol",
    source: "survey-labels",
    minzoom: SURVEY_LABEL_ZOOM,
    layout: {
      "text-field": ["get", "s"],
      "text-font": ["Open Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], SURVEY_LABEL_ZOOM, 11, 19, 18],
    },
    paint: { "text-color": LAYER_COLORS.surveyLabel, "text-halo-color": "#ffeb3b", "text-halo-width": 1.4 },
  });
  map.addLayer({
    id: "village-label",
    type: "symbol",
    source: "village-labels",
    maxzoom: SURVEY_LABEL_ZOOM,
    layout: { "text-field": ["get", "name"], "text-font": ["Open Sans Bold"], "text-size": 13 },
    paint: { "text-color": "#ffffff", "text-halo-color": "#1b5e20", "text-halo-width": 1.6 },
  });
}

/** road widening: NH centre lines + modelled corridors (from /api/roads) */
export function addRoadLayers(map, rd) {
  map.addSource("corridors", { type: "geojson", data: rd.corridors });
  map.addSource("highways", { type: "geojson", data: rd.highways });
  map.addSource("highway-labels", { type: "geojson", data: rd.highways });
  map.addLayer(
    { id: "corridor-fill", type: "fill", source: "corridors", paint: { "fill-color": LAYER_COLORS.corridor, "fill-opacity": 0.18 } },
    "survey-line",
  );
  map.addLayer(
    {
      id: "corridor-line",
      type: "line",
      source: "corridors",
      paint: { "line-color": LAYER_COLORS.corridor, "line-width": 1.2, "line-dasharray": [2, 2] },
    },
    "survey-line",
  );
  map.addLayer(
    {
      id: "rw-parcel-fill",
      type: "fill",
      source: "surveys",
      filter: [">=", ["get", "rw"], 1],
      paint: { "fill-color": ["match", ["get", "rw"], 2, "#c62828", "#ef6c00"], "fill-opacity": 0.35 },
    },
    "survey-line",
  );
  map.addLayer(
    {
      id: "highway-line",
      type: "line",
      source: "highways",
      paint: { "line-color": "#ffab00", "line-width": ["interpolate", ["linear"], ["zoom"], 9, 2, 16, 4] },
    },
    "village-line",
  );
  map.addLayer({
    id: "highway-label",
    type: "symbol",
    source: "highway-labels",
    layout: {
      "symbol-placement": "line",
      "text-field": ["get", "name"],
      "text-font": ["Open Sans Bold"],
      "text-size": 12,
    },
    paint: { "text-color": "#4e2600", "text-halo-color": "#ffd180", "text-halo-width": 2 },
  });
}

/**
 * TASMAC shops in view, and the line from the selected plot to its nearest operating shop, under the text labels.
 * Text labels get their own copy of the data: when the font server cannot be reached, a source that feeds a text
 * layer fails to load, and the dots and lines must not depend on that.
 */
export function addTasmacLayers(map) {
  map.addSource("tasmac", { type: "geojson", data: EMPTY });
  map.addSource("tasmac-labels", { type: "geojson", data: EMPTY });
  map.addSource("tasmac-link", { type: "geojson", data: EMPTY });
  map.addSource("tasmac-link-labels", { type: "geojson", data: EMPTY });
  map.addLayer(
    {
      id: "tasmac-dot",
      type: "circle",
      source: "tasmac",
      minzoom: TASMAC_MIN_ZOOM,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 3, 15, 5.5, 18, 8],
        // purple = trading, grey = closed / not trading / unknown; faded = position in doubt
        "circle-color": ["match", ["get", "status"], "trading", LAYER_COLORS.tasmac, "#9e9e9e"],
        "circle-opacity": ["case", ["==", ["get", "conf"], "ok"], 0.95, 0.5],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 1.4,
      },
    },
    "survey-label",
  );
  map.addLayer(
    {
      id: "tasmac-label",
      type: "symbol",
      source: "tasmac-labels",
      minzoom: SURVEY_LABEL_ZOOM,
      layout: {
        "text-field": ["concat", "TASMAC ", ["get", "no"]],
        "text-font": ["Open Sans Bold"],
        "text-size": 11,
        "text-offset": [0, 1.3],
        "text-anchor": "top",
      },
      paint: { "text-color": "#4a148c", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
    },
    "survey-label",
  );
  map.addLayer(
    {
      id: "tasmac-link-line",
      type: "line",
      source: "tasmac-link",
      filter: ["==", ["geometry-type"], "LineString"],
      paint: { "line-color": LAYER_COLORS.tasmac, "line-width": 2.5, "line-dasharray": [2, 1.5] },
    },
    "survey-label",
  );
  map.addLayer(
    {
      id: "tasmac-link-dot",
      type: "circle",
      source: "tasmac-link",
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": 8,
        "circle-color": LAYER_COLORS.tasmac,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 2.5,
      },
    },
    "survey-label",
  );
  map.addLayer(
    {
      id: "tasmac-link-label",
      type: "symbol",
      source: "tasmac-link-labels",
      filter: ["==", ["geometry-type"], "LineString"],
      layout: {
        "symbol-placement": "line-center",
        "text-field": ["get", "d"],
        "text-font": ["Open Sans Bold"],
        "text-size": 13,
        "text-offset": [0, -0.8],
      },
      paint: { "text-color": "#4a148c", "text-halo-color": "#ffffff", "text-halo-width": 2 },
    },
    "survey-label",
  );
}
