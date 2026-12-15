import { FAC_RANK } from "../logic.js";
import { dateTime } from "../logic/dates.js";
import { distanceText } from "../logic/distanceText.js";
import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { br } from "./ui/br.jsx";
import { s } from "./ui/s.js";

export function FacilitiesBody({ f, p }) {
  const fac = f.tngis?.facilities;
  if (!fac) return <NotChecked what="government facilities are read from the TNGIS GI Viewer with the patta and FMB sketch, and that step was not run" />;
  const line = (name, km, i) =>
    i === 0 ? (
      <>
        <b>{s(name)}</b> · {km}
      </>
    ) : (
      `${s(name)} · ${km}`
    );
  const rows = Object.entries(fac)
    .filter(([, v]) => v.length)
    .map(([k, v]) => ({
      rank: FAC_RANK(k),
      row: [k, br(v.map((x, i) => line(x.name, `${x.km} km`, i)))],
    }));
  // TNGIS has no college list, so colleges come from the OpenStreetMap layer, right after schools.
  const col = p?.nearby?.places?.college?.items || [];
  if (col.length)
    rows.push({
      rank: 1,
      row: [
        <>
          Colleges / universities <small>(OpenStreetMap)</small>
        </>,
        br(col.map((x, i) => line(x.name || "(name not mapped)", distanceText(+x.km * 1000), i))),
      ],
    });
  rows.sort((a, b) => a.rank - b.rank); // stable, so equal ranks keep the TNGIS order
  const sorted = rows.map((r) => r.row);
  const none = Object.entries(fac)
    .filter(([, v]) => !v.length)
    .map(([k]) => k);
  return (
    <>
      <Kv rows={sorted.length ? sorted : [["Facilities", "None listed"]]} />
      {none.length ? <Src>{`None listed for: ${none.join(", ")}.`}</Src> : null}
      <Src>{`Source: TNGIS GI Viewer (N-Facility), checked ${dateTime(f.tngis.when)}. Distances as shown by TNGIS.`}</Src>
    </>
  );
}
