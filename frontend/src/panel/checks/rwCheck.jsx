import { TONE } from "../../lib/status.js";
import { fmtIN } from "../../lib/format.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";

export function rwCheck(rw) {
  if (!rw) return null;
  const cls = "rw";
  if (rw.status === "notified")
    return {
      tone: TONE.adverse,
      cls,
      body: (
        <>
          <Title>Notified for road acquisition</Title>
          {rw.notices.map((n, i) => (
            <div key={i}>
              Survey <b>{n.survey_no}</b>: {n.project || ""} · {n.act_section || ""} · {n.notification_no || ""} (
              {n.date || ""})
              {n.area_to_acquire_m2 ? (
                <>
                  {" · "}
                  <b>{fmtIN(n.area_to_acquire_m2)} m²</b> to acquire
                </>
              ) : null}
              {n.source_url ? (
                <>
                  {" · "}
                  <a href={n.source_url} target="_blank" rel="noreferrer">
                    notice
                  </a>
                </>
              ) : null}
            </div>
          ))}
        </>
      ),
    };
  if (rw.status === "corridor")
    return {
      tone: TONE.confirm,
      cls,
      body: (
        <>
          <Title>Inside {rw.corridor.map((h) => h.road).join(", ")} widening corridor</Title>
          {rw.corridor.map((h, i) => (
            <div key={i}>
              {h.road}: {h.distance_m} m from centre line · <b>{fmtIN(h.area_60_m2)} m²</b> ({h.pct_60}%) inside 60 m ROW ·{" "}
              {fmtIN(h.area_45_m2)} m² inside 45 m ROW
            </div>
          ))}
          <Note>{rw.method} Check official 3A/3D or Sec 15 notices before buying.</Note>
        </>
      ),
    };
  return {
    tone: TONE.clear,
    cls,
    body: (
      <>
        <Title>No NH widening corridor on this survey</Title>
        {rw.nearest_nh ? (
          <div>
            Nearest national highway: {rw.nearest_nh.road}, {(rw.nearest_nh.distance_m / 1000).toFixed(1)} km away
          </div>
        ) : null}
        <Note>Checked: {rw.sources_checked.join(" · ")}. State highway and master-plan widening not yet included.</Note>
      </>
    ),
  };
}
