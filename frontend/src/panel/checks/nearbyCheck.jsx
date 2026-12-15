import { TONE } from "../../lib/status.js";
import Note from "../parts/Note.jsx";
import NotLoaded from "../parts/NotLoaded.jsx";

const NEAR_ORDER = [
  "school",
  "college",
  "hospital",
  "clinic",
  "bus_stand",
  "railway",
  "metro",
  "airport",
  "junction",
  "it_park",
  "rail_line",
  "metro_line",
];
export function nearbyCheck(n) {
  if (!n) return null;
  const warned = (n.warnings || []).length > 0;
  const cls = "rw small";
  if (n.status === "not_loaded")
    return { tone: TONE.none, cls, body: <NotLoaded what="Nearby places" cmd="python backend/tools/build_osm_layers.py nearby" /> };
  const km = (k) => (k < 1 ? `${Math.round(k * 1000)} m` : `${k.toFixed(1)} km`);
  const rows = NEAR_ORDER.filter((c) => n.places[c]);
  return {
    tone: warned ? TONE.confirm : TONE.clear,
    cls,
    body: (
      <>
        <b className="t">Nearby</b>
        {(n.warnings || []).map((w, i) => (
          <div key={"w" + i} style={{ color: "var(--st-confirm)" }}>
            {w.label} {w.inside ? "touches the plot" : km(w.m / 1000) + " away"}
            {w.name ? " · " + w.name : ""}
          </div>
        ))}
        {rows.length ? (
          rows.map((c) => {
            const P = n.places[c]; // every place found, nearest first
            return (
              <div key={c}>
                {P.label}:{" "}
                {P.items.map((it, i) => {
                  const inner = (
                    <>
                      <b>{km(it.km)}</b>
                      {it.name ? " · " + it.name : " · (name not mapped)"}
                    </>
                  );
                  return i ? (
                    <span key={i}>
                      <br />
                      <span style={{ paddingLeft: 14, color: "var(--muted)" }}>{inner}</span>
                    </span>
                  ) : (
                    <span key={i}>{inner}</span>
                  );
                })}
              </div>
            );
          })
        ) : (
          <div>Nothing mapped nearby.</div>
        )}
        <Note>Straight-line distances. {n.source}; small or new places can be missing.</Note>
      </>
    ),
  };
}
