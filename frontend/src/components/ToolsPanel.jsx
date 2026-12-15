// "Layers and tools": basemap choice and layer checkboxes. State lives in the store; <MapView> applies it.
import { BASEMAPS, LAYER_COLORS } from "../map/layers.js";
import { useStore } from "../store/useStore.js";

const LAYERS = [
  ["village", "Village boundary", { background: LAYER_COLORS.village }],
  ["survey", "Survey boundary", { background: LAYER_COLORS.survey }],
  ["roads", "Road widening (NH 60 m corridor)", { background: LAYER_COLORS.corridor, height: 8, opacity: 0.6 }],
  [
    "tasmac",
    "TASMAC shops (zoom in)",
    { background: LAYER_COLORS.tasmac, width: 10, height: 10, borderRadius: "50%", margin: "0 4px" },
  ],
  ["labels", "Survey numbers and village names", { background: LAYER_COLORS.surveyLabel }],
];

export default function ToolsPanel() {
  const basemap = useStore((s) => s.basemap);
  const layerOn = useStore((s) => s.layerOn);
  const { setBasemap, setLayerOn } = useStore.getState();
  return (
    <div id="tools">
      <h3>
        Layers and <em>tools</em>
      </h3>
      <div className="sec" id="basemapsTitle">
        Basemap
      </div>
      <div className="chips" id="basemaps" role="group" aria-labelledby="basemapsTitle">
        {Object.keys(BASEMAPS).map((n) => (
          <button
            type="button"
            key={n}
            className={"chip" + (n === basemap ? " on" : "")}
            data-name={n}
            aria-pressed={n === basemap}
            onClick={() => setBasemap(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="sec">Layers</div>
      {LAYERS.map(([key, label, sw]) => (
        <label className="l" key={key}>
          <input
            type="checkbox"
            data-layer={key}
            checked={layerOn[key]}
            onChange={(e) => setLayerOn(key, e.target.checked)}
          />
          <span className="sw" style={sw} aria-hidden="true"></span>
          {label}
        </label>
      ))}
    </div>
  );
}
