import { TONE } from "../../lib/status.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";
import NotLoaded from "../parts/NotLoaded.jsx";

export function gwCheck(g) {
  if (!g) return null;
  const cls = "rw small";
  if (g.status === "not_loaded")
    return {
      tone: TONE.none,
      cls,
      body: (
        <NotLoaded what="Groundwater check" cmd="python backend/tools/build_groundwater.py <file>">
          Download the CGWB well data first.
        </NotLoaded>
      ),
    };
  if (g.status !== "ok")
    return {
      tone: TONE.none,
      cls,
      body: (
        <>
          <Title>Groundwater: not checked</Title>
          <div>{g.note}</div>
        </>
      ),
    };
  const ch = (w) =>
    w.change_m == null ? "" : ` · ${w.change_m > 0 ? "fell" : "rose"} ${Math.abs(w.change_m)} m ${w.change_note}`;
  return {
    tone: g.band === "deep" || g.band === "very deep" ? TONE.confirm : TONE.clear,
    cls,
    body: (
      <>
        <Title>
          Groundwater about {g.avg_depth_m} m below ground ({g.band})
        </Title>
        {g.wells.map((w, i) => (
          <div key={i}>
            {w.name || "Well"} {w.type ? "(" + w.type + ")" : ""}: {w.depth_m} m · {w.distance_km} km away
            {w.date ? " · " + w.date : ""}
            {ch(w)}
          </div>
        ))}
        <Note>{g.source}. Regional wells, not a reading on this plot.</Note>
      </>
    ),
  };
}
