import { TONE } from "../../lib/status.js";
import { fmtIN } from "../../lib/format.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";
import NotLoaded from "../parts/NotLoaded.jsx";
import ItemName from "../parts/ItemName.jsx";

export function burialCheck(b) {
  if (!b) return null;
  const cls = "rw small";
  if (b.status === "not_loaded")
    return { tone: TONE.none, cls, body: <NotLoaded what="Burial ground check" cmd="python backend/tools/build_osm_layers.py" /> };
  if (b.status === "inside")
    return {
      tone: TONE.adverse,
      cls,
      body: (
        <>
          <Title>Overlaps a burial ground</Title>
          {b.inside.map((x, i) => (
            <div key={i}>
              <ItemName x={x} />: {fmtIN(x.overlap_m2)} m² ({x.pct}%) of the plot
            </div>
          ))}
          <Note>Map check ({b.source}). The A-Register (Land type) is the official record.</Note>
        </>
      ),
    };
  if (b.status === "near")
    return {
      tone: TONE.confirm,
      cls,
      body: (
        <>
          <Title>Burial ground within {b.near_m} m</Title>
          {b.near.map((x, i) => (
            <div key={i}>
              <ItemName x={x} />: {x.distance_m ? x.distance_m + " m away" : "touches the plot"}
            </div>
          ))}
          <Note>
            Local building rules can restrict homes near burial grounds; check with the local body. {b.source}.
          </Note>
        </>
      ),
    };
  return {
    tone: TONE.clear,
    cls,
    body: (
      <>
        <Title>No mapped burial ground within {b.near_m} m</Title>
        <Note>{b.source}. Small village burial grounds can be missing; the A-Register is the official check.</Note>
      </>
    ),
  };
}
