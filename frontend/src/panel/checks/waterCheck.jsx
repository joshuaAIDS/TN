import { TONE } from "../../lib/status.js";
import { fmtIN } from "../../lib/format.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";
import NotLoaded from "../parts/NotLoaded.jsx";
import ItemName from "../parts/ItemName.jsx";

export function waterCheck(w) {
  if (!w) return null;
  const cls = "rw small";
  if (w.status === "not_loaded")
    return { tone: TONE.none, cls, body: <NotLoaded what="Water body check" cmd="python backend/tools/build_water.py" /> };
  if (w.status === "inside")
    return {
      tone: TONE.adverse,
      cls,
      body: (
        <>
          <Title>Overlaps a water body</Title>
          {w.inside.map((x, i) => (
            <div key={i}>
              <ItemName x={x} />: {fmtIN(x.overlap_m2)} m² ({x.pct}%) of the plot
            </div>
          ))}
          <Note>
            Map check against {w.source}.
            {w.inside.every((x) => x.pct < 10) ? " A small overlap can be the two maps not lining up." : ""} Confirm
            with the A-Register / FMB.
          </Note>
        </>
      ),
    };
  if (w.status === "near")
    return {
      tone: TONE.confirm,
      cls,
      body: (
        <>
          <Title>Within {w.near_m} m of a water body</Title>
          {w.near.map((x, i) => (
            <div key={i}>
              <ItemName x={x} />: {x.distance_m} m away
            </div>
          ))}
          <Note>Buffer zones around tanks and channels can limit building. {w.source}.</Note>
        </>
      ),
    };
  return {
    tone: TONE.clear,
    cls,
    body: (
      <>
        <Title>No mapped water body on or next to this survey</Title>
        {w.nearest ? (
          <div>
            Nearest mapped: <ItemName x={w.nearest} />, {w.nearest.distance_m} m away
          </div>
        ) : null}
        <Note>
          {w.source}. Small, dry or filled-in tanks can be missing from this map. The A-Register (land type) is the
          official check.
        </Note>
      </>
    ),
  };
}
