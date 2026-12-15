import { TONE } from "../../lib/status.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";
import NotLoaded from "../parts/NotLoaded.jsx";

const ZONE = {
  high: { tone: TONE.adverse, title: "In a high flood hazard zone" },
  moderate: { tone: TONE.confirm, title: "In a moderate flood hazard zone" },
  low: { tone: TONE.clear, title: "In a low flood hazard zone" },
};
const LABEL = { high: "High hazard", moderate: "Moderate hazard", low: "Low hazard" };

export function floodCheck(f) {
  if (!f) return null;
  const cls = "rw small";
  if (f.status === "not_loaded")
    return {
      tone: TONE.none,
      cls,
      body: <NotLoaded what="Flood hazard check" cmd="python backend/tools/build_flood_hazard.py" />,
    };
  const source = (
    <Note>
      {f.source}, dataset of {f.dataset_date} ({f.licence}). A hazard map, not a flood record: ask neighbours and the
      local body about water-logging in past floods.
    </Note>
  );
  const z = ZONE[f.status];
  if (!z)
    return {
      tone: TONE.none,
      cls,
      body: (
        <>
          <Title>Flood hazard: not mapped here</Title>
          <div>The Chennai flood hazard map does not cover this survey, so it is not checked.</div>
          {source}
        </>
      ),
    };
  const outside = Math.round(100 - f.mapped_pct);
  return {
    tone: z.tone,
    cls,
    body: (
      <>
        <Title>{z.title}</Title>
        {f.zones.map((x) => (
          <div key={x.zone}>
            {LABEL[x.zone]}: {x.pct}% of the plot
          </div>
        ))}
        {outside >= 2 ? <div>{outside}% of the plot is outside the mapped area.</div> : null}
        {source}
      </>
    ),
  };
}
