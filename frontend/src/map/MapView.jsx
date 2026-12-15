// One MapLibre instance for the life of the component. Panels and dialogs reach it through the store:
// `mapApi` for camera moves, `basemap` / `layerOn` from the tools panel, `parcel` / `pin` for the selection.
import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { DS } from "../lib/dataSource.js";
import { surveyAttribution } from "../lib/stateConfig.js";
import { useStore } from "../store/useStore.js";
import {
  EMPTY,
  LAYER_GROUPS,
  MAP_STYLE,
  addBaseLayers,
  addRoadLayers,
  addTasmacLayers,
  setBasemap,
  setGroupVisible,
} from "./layers.js";
import { createLoaders, drawTasmacLink } from "./loaders.js";
import { createPicker, perFrame } from "./interaction.js";
import { PLOT_ZOOM } from "./navigation.js";

const SETTLE_MS = 250; // wait for the map to stop moving before loading the view
const MARKER_COLOR = "#e53935";

export default function MapView() {
  const box = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [ready, setReady] = useState(false);
  const parcel = useStore((s) => s.parcel);
  const pin = useStore((s) => s.pin);
  const basemap = useStore((s) => s.basemap);
  const layerOn = useStore((s) => s.layerOn);

  useEffect(() => {
    const m0 = useStore.getState().meta;
    const map = new maplibregl.Map({
      container: box.current,
      center: m0?.center || [78.4, 10.85], // all of Tamil Nadu until /api/meta gives the data's extent
      zoom: 6.3,
      maxZoom: 20,
      style: MAP_STYLE,
      attributionControl: { compact: false, customAttribution: surveyAttribution(m0) },
    });
    mapRef.current = map;
    let dead = false;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-left");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");

    useStore.getState().setMapApi({
      flyTo: (o) => map.flyTo(o),
      fitBounds: (b, o) => map.fitBounds(b, o),
      fitPoints: (pts, o) => {
        const b = new maplibregl.LngLatBounds();
        pts.forEach((pt) => b.extend(pt));
        map.fitBounds(b, o);
      },
      width: () => map.getContainer().clientWidth,
    });

    const loaders = createLoaders(map);
    const pick = createPicker();
    const showCoords = perFrame((ll) => useStore.getState().setCoords(`${ll.lat.toFixed(6)}, ${ll.lng.toFixed(6)}`));
    let moveTimer = null;
    map.on("moveend", () => {
      clearTimeout(moveTimer);
      moveTimer = setTimeout(loaders.all, SETTLE_MS);
    });
    map.on("mousemove", (e) => showCoords(e.lngLat));
    map.on("click", (e) => pick(e.lngLat.lng, e.lngLat.lat));

    map.on("load", async () => {
      addBaseLayers(map);
      try {
        const rd = await DS.roads();
        if (dead) return;
        addRoadLayers(map, rd);
      } catch (e) {
        console.warn("roads layer", e);
      }
      try {
        addTasmacLayers(map); // a failure here must never stop the map
      } catch (e) {
        console.warn("tasmac layer", e);
      }
      if (dead) return;
      setReady(true);
      try {
        const m = await DS.meta();
        if (dead) return;
        useStore.getState().setMeta(m);
        const chosen = useStore.getState().parcel; // found from Tools before the map was first opened
        if (chosen?.centroid) map.jumpTo({ center: [chosen.centroid[1], chosen.centroid[0]], zoom: PLOT_ZOOM });
        else if (m.bbox)
          map.fitBounds(
            [
              [m.bbox[0], m.bbox[1]],
              [m.bbox[2], m.bbox[3]],
            ],
            { padding: 30, duration: 0 },
          );
      } catch {
        useStore.getState().setMeta(false);
      }
      loaders.all();
    });

    return () => {
      dead = true;
      clearTimeout(moveTimer);
      showCoords.cancel();
      pick.cancel();
      loaders.dispose();
      markerRef.current?.remove();
      markerRef.current = null;
      useStore.getState().setMapApi(null);
      setReady(false);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (ready) setBasemap(mapRef.current, basemap);
  }, [ready, basemap]);
  useEffect(() => {
    if (!ready) return;
    Object.keys(LAYER_GROUPS).forEach((g) => setGroupVisible(mapRef.current, g, layerOn[g]));
  }, [ready, layerOn]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.getSource("selected").setData(parcel ? { type: "Feature", properties: {}, geometry: parcel.geometry } : EMPTY);
    drawTasmacLink(map, parcel ? parcel.tasmac : null);
    if (!parcel || !pin) {
      markerRef.current?.remove();
      markerRef.current = null;
    } else if (markerRef.current) markerRef.current.setLngLat([pin.lng, pin.lat]);
    else markerRef.current = new maplibregl.Marker({ color: MARKER_COLOR }).setLngLat([pin.lng, pin.lat]).addTo(map);
  }, [ready, parcel, pin]);

  return <div id="map" ref={box} />;
}
