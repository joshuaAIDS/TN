// The plot panel: details of the selected plot, the map checks, the records to download and the "Documents and checks" tiles.
import { useMemo, useRef } from "react";
import { isAP } from "../lib/stateConfig.js";
import { useStore, useFacts } from "../store/useStore.js";
import Ico from "./parts/Ico.jsx";
import PlotDetails from "./PlotDetails.jsx";
import DocTiles from "./DocTiles.jsx";
import RecordDownloads from "./RecordDownloads.jsx";
import {
  rwCheck,
  waterCheck,
  gwCheck,
  powerCheck,
  burialCheck,
  nearbyCheck,
  tasmacCheck,
  floodCheck,
  soilCheck,
  shapeCheck,
  railwayCheck,
  aerodromeCheck,
  quarryCheck,
  defenceCheck,
} from "./checks.jsx";

/** the details boxes, in the order shown */
const BOXES = "shape rw water gw soil power burial flood railway aerodrome quarry defence nearby tasmac".split(" ");
const PANEL_WIDTH = 470;

/** fit the plot and its nearest TASMAC shop on screen, clear of the plot panel */
function showTasmac(p, shop) {
  const mapApi = useStore.getState().mapApi;
  if (!mapApi) return;
  const [lat, lng] = p.centroid;
  mapApi.fitPoints([...shop.link, [lng, lat]], {
    padding: { top: 90, bottom: 90, left: Math.min(PANEL_WIDTH, mapApi.width() * 0.45), right: 90 },
    maxZoom: 17,
    duration: 900,
  });
}

export function plotChecks(p) {
  return {
    rw: rwCheck(p.road_widening),
    water: waterCheck(p.water),
    gw: gwCheck(p.groundwater),
    soil: soilCheck(p.soil),
    shape: shapeCheck(p.shape),
    power: powerCheck(p.power),
    burial: burialCheck(p.burial),
    nearby: nearbyCheck(p.nearby),
    tasmac: tasmacCheck(p.tasmac, (shop) => showTasmac(p, shop)),
    flood: floodCheck(p.flood),
    railway: railwayCheck(p.railway),
    aerodrome: aerodromeCheck(p.aerodrome),
    quarry: quarryCheck(p.quarry),
    defence: defenceCheck(p.defence),
  };
}

export default function PlotPanel() {
  const p = useStore((s) => s.parcel);
  const ap = isAP(useStore((s) => s.meta)) || p?.state === "AP";
  const pin = useStore((s) => s.pin);
  const F = useFacts(p);
  const refs = useRef({});
  const checks = useMemo(() => (p ? plotChecks(p) : {}), [p]);
  if (!p) return null;

  const visibleBoxes = ap ? BOXES.filter((k) => k !== "tasmac" && k !== "flood") : BOXES;
  const jump = (k) => refs.current[k]?.scrollIntoView({ behavior: "smooth", block: "center" });
  return (
    <div id="info" style={{ display: "block" }}>
      <div className="hd">
        <b>
          Land <em>parcel</em>
        </b>
        <small id="iCoord">{pin ? `(${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)})` : ""}</small>
        <button
          type="button"
          className="x"
          id="iClose"
          aria-label="Close the plot panel"
          onClick={() => useStore.getState().clearParcel()}
        >
          <Ico>
            <path d="M6 6l12 12M18 6 6 18" />
          </Ico>
        </button>
      </div>
      <div className="bd">
        <PlotDetails p={p} />
        {visibleBoxes.map((k) =>
          checks[k] ? (
            <div
              key={k}
              id={"box-" + k}
              ref={(el) => (refs.current[k] = el)}
              className={`${checks[k].cls} ${checks[k].tone}`}
            >
              {checks[k].body}
            </div>
          ) : null,
        )}
        <RecordDownloads p={p} facts={F} />
        <DocTiles facts={F} checks={checks} onJump={jump} />
        <div className="note">
          Boundaries are an investigative aid, not legal proof. The area is computed from the digital boundary and
          can differ from the recorded extent.
        </div>
      </div>
    </div>
  );
}
