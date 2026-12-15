import { TONE } from "../../lib/status.js";
import { fmtIN, kmText } from "../../lib/format.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";
import NotLoaded from "../parts/NotLoaded.jsx";
import ItemName from "../parts/ItemName.jsx";

const where = (x) =>
  x.length_m != null
    ? `about ${x.length_m} m of track over the plot`
    : x.overlap_m2 != null
      ? `${fmtIN(x.overlap_m2)} m² (${x.pct}%) of the plot`
      : x.distance_m
        ? `${kmText(x.distance_m)} away`
        : "touches the plot";

const sourceText = (z) =>
  z.source + (z.dataset_date && !z.source.includes(z.dataset_date) ? `, ${z.dataset_date}` : "");

function zoneCheck(z, w) {
  if (!z) return null;
  const cls = "rw small";
  if (z.status === "not_loaded")
    return { tone: TONE.none, cls, body: <NotLoaded what={w.what} cmd="python backend/tools/build_all.py --only osm" /> };
  const list = (items) =>
    items.map((x, i) => (
      <div key={i}>
        <ItemName x={x} />: {where(x)}
      </div>
    ));
  const source = <Note>Approximate, from {sourceText(z)}. Small or new features can be missing.</Note>;
  if (z.status === "inside")
    return {
      tone: TONE.adverse,
      cls,
      body: (
        <>
          <Title>{w.inside}</Title>
          {list(z.inside)}
          <Note>{w.insideNote}</Note>
          {source}
        </>
      ),
    };
  if (z.status === "near")
    return {
      tone: TONE.confirm,
      cls,
      body: (
        <>
          <Title>{w.near(z)}</Title>
          {list(z.near)}
          <Note>{w.nearNote}</Note>
          {source}
        </>
      ),
    };
  return {
    tone: TONE.clear,
    cls,
    body: (
      <>
        <Title>{w.clear(z)}</Title>
        {z.nearest ? (
          <div>
            Nearest mapped: <ItemName x={z.nearest} />, {kmText(z.nearest.distance_m)} away
          </div>
        ) : null}
        {w.clearNote ? <Note>{w.clearNote}</Note> : null}
        {source}
      </>
    ),
  };
}

const RAILWAY = {
  what: "Railway check",
  inside: "A railway track or railway land is on this survey",
  insideNote:
    "Railway land cannot be bought or built on. Confirm the railway boundary on site and with the Southern Railway divisional office.",
  near: (z) => `Railway track within ${z.near_m} m`,
  nearNote:
    "Building close to railway land can need a no-objection certificate from the Railways. The railway land boundary usually lies beyond the track: confirm it on site.",
  clear: (z) => `No mapped railway within ${z.near_m} m`,
  clearNote: "Railway land can extend beyond the track. Confirm the boundary on site when a line is close.",
};

const AERODROME = {
  what: "Aerodrome check",
  inside: "This survey is on mapped aerodrome land",
  insideNote:
    "Airport and airfield land is not open to private building. Confirm with the Airports Authority of India or the defence authority.",
  near: (z) => `Aerodrome within ${z.near_m / 1000} km: height clearance may apply`,
  nearNote:
    "A building near an aerodrome can need a height clearance NOC from the Airports Authority of India. Check the permitted height on the AAI NOCAS colour-coded zoning map. The distance is to the aerodrome boundary.",
  clear: (z) => `No mapped aerodrome within ${z.near_m / 1000} km`,
};

const QUARRY = {
  what: "Quarry check",
  inside: "A mapped quarry overlaps this survey",
  insideNote:
    "Quarried land can be unstable or below the surrounding ground. Inspect the land and ask the Department of Geology and Mining about leases.",
  near: (z) => `Quarry within ${z.near_m} m`,
  nearNote:
    "Blasting, dust and heavy vehicles can affect plots near a working quarry. Check on site whether it is active.",
  clear: (z) => `No mapped quarry within ${z.near_m} m`,
};

const DEFENCE = {
  what: "Defence land check",
  inside: "This survey is on mapped defence land",
  insideNote: "Defence land is not for private sale. Confirm with the Defence Estates Officer.",
  near: (z) => `Defence land within ${z.near_m} m`,
  nearNote:
    "Building next to defence land can need a no-objection certificate from the local military authority. Confirm the boundary on site.",
  clear: (z) => `No mapped defence land within ${z.near_m} m`,
};

export const railwayCheck = (z) => zoneCheck(z, RAILWAY);
export const aerodromeCheck = (z) => zoneCheck(z, AERODROME);
export const quarryCheck = (z) => zoneCheck(z, QUARRY);
export const defenceCheck = (z) => zoneCheck(z, DEFENCE);
