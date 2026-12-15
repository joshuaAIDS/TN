import { Card } from "../../bodies/ui/Card.jsx";
import { zoneWhere } from "../../logic/locationChecks.js";
import { StatusTag } from "../StatusTag.jsx";
import { dateTime } from "../../logic/dates.js";

const IDS = ["flood_zone", "railway", "aerodrome", "quarry", "defence"];
const LAYER = { flood_zone: "flood" };

function Items({ z }) {
  const items = [...(z?.inside || []), ...(z?.near || [])];
  if (!items.length) return null;
  return (
    <ul className="locitems">
      {items.map((x, i) => (
        <li key={i}>
          {x.name || x.kind}
          {x.name && x.kind ? <small> ({x.kind})</small> : null}: {zoneWhere(x)} <small>Approximate</small>
        </li>
      ))}
    </ul>
  );
}

export function LocationCard({ p, C }) {
  return (
    <Card ic="plot" title="Location hazards" sub="Flood hazard zones and mapped railway, aerodrome, quarry and defence land">
      <div className="locs">
        {IDS.map((id) => {
          const c = C[id],
            z = p[LAYER[id] || id];
          return (
            <div className="loc" key={id}>
              <div className="lt">
                <b>{c.label}</b>
                <StatusTag c={c} />
              </div>
              <div>{c.finding}</div>
              <Items z={z} />
              <div className="src">
                {c.source}
                {z?.dataset_date ? ` · dataset ${z.dataset_date}` : ""}
                {c.checkedAt ? ` · checked ${dateTime(c.checkedAt)}` : ""}
                {z?.approximate ? " · outlines and distances are approximate" : ""}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
