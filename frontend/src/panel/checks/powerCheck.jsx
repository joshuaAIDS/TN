import { TONE } from "../../lib/status.js";
import { plural } from "../../lib/format.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";
import NotLoaded from "../parts/NotLoaded.jsx";

export function powerCheck(w) {
  if (!w) return null;
  const cls = "rw small";
  if (w.status === "not_loaded")
    return { tone: TONE.none, cls, body: <NotLoaded what="HT power line check" cmd="python backend/tools/build_osm_layers.py" /> };
  const name = (x) => `${x.kv ? x.kv + " kV " : ""}${x.kind}${x.name ? " (" + x.name + ")" : ""}`;
  if (w.status === "crosses")
    return {
      tone: TONE.adverse,
      cls,
      body: (
        <>
          <Title>An HT power line passes over this survey</Title>
          {w.crosses.map((x, i) => (
            <div key={i}>
              {name(x)}: about {x.length_m} m of line over the plot
            </div>
          ))}
          {w.towers_on_plot ? (
            <div>
              {w.towers_on_plot} {plural(w.towers_on_plot, "tower", "towers")} on the plot
            </div>
          ) : null}
          <Note>No building is allowed under the line or inside its safety corridor. {w.source}.</Note>
        </>
      ),
    };
  if (w.status === "corridor")
    return {
      tone: TONE.adverse,
      cls,
      body: (
        <>
          <Title>Inside an HT line safety corridor</Title>
          {w.corridor.map((x, i) => (
            <div key={i}>
              {name(x)}: {x.distance_m} m away (corridor about {x.corridor_m} m each side)
            </div>
          ))}
          <Note>
            Building close to the line is restricted. Corridor widths are typical values; confirm with TANGEDCO /
            TANTRANSCO. {w.source}.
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
          <Title>Power line within {w.look_m} m</Title>
          {w.near.map((x, i) => (
            <div key={i}>
              {name(x)}: {x.distance_m} m away
            </div>
          ))}
          <Note>Outside the usual safety corridor. {w.source}.</Note>
        </>
      ),
    };
  return {
    tone: TONE.clear,
    cls,
    body: (
      <>
        <Title>No mapped HT power line within {w.look_m} m</Title>
        <Note>{w.source}. Smaller 11 kV lines are often not mapped; check on site.</Note>
      </>
    ),
  };
}
