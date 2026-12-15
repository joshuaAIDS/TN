import { TONE } from "../../lib/status.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";
import NotLoaded from "../parts/NotLoaded.jsx";
import { soilAway, soilName } from "../../report/logic/soilText.js";

export function soilCheck(s) {
  if (!s) return null;
  const cls = "rw small";
  if (s.status === "not_loaded")
    return {
      tone: TONE.none,
      cls,
      body: (
        <NotLoaded what="Soil type check" cmd="python backend/tools/build_soil.py">
          Download the SoilGrids soil layers first.
        </NotLoaded>
      ),
    };
  if (s.status !== "ok")
    return {
      tone: TONE.none,
      cls,
      body: (
        <>
          <Title>Soil: no estimate here</Title>
          <div>{s.note}</div>
        </>
      ),
    };
  return {
    tone: s.risk === "low" ? TONE.clear : TONE.confirm,
    cls,
    body: (
      <>
        <Title>Soil: {soilName(s)}</Title>
        <div>
          {s.texture} at {s.depth}: clay {s.clay_pct}%, sand {s.sand_pct}%, silt {s.silt_pct}%
        </div>
        {s.note && <div>{s.note}</div>}
        <Note>
          {s.source}. Estimated{soilAway(s)}, not a soil test: get one before designing the foundation.
        </Note>
      </>
    ),
  };
}
