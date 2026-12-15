import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { s } from "./ui/s.js";

export function GwBody({ p }) {
  const G = p.groundwater;
  if (!G || G.status === "not_loaded")
    return (
      <NotChecked what="the CGWB well data is not available for this area" />
    );
  if (G.status !== "ok") return <Src>{s(G.note || "No well nearby")}</Src>;
  return (
    <>
      <Kv
        rows={[
          ["Average depth to water", `${G.avg_depth_m} m below ground (${s(G.band)})`],
          ...G.wells.map((w, i) => [
            `Well ${i + 1} · ${w.distance_km} km`,
            `${w.depth_m} m${w.date ? " on " + s(w.date) : ""}${w.change_m == null ? "" : ` · ${w.change_m > 0 ? "fell" : "rose"} ${Math.abs(w.change_m)} m ${s(w.change_note)}`}`,
          ]),
        ]}
      />
      <Src>{`Source: ${s(G.source)}. Regional observation wells, not a reading on this plot.`}</Src>
    </>
  );
}
