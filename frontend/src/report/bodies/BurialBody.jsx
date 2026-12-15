import { fmtIN as fmt } from "../../lib/format.js";
import { distanceText } from "../logic/distanceText.js";
import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { br } from "./ui/br.jsx";
import { s } from "./ui/s.js";

export function BurialBody({ p }) {
  const B = p.burial;
  if (!B || B.status === "not_loaded")
    return (
      <NotChecked what="the burial ground map is not available for this area" />
    );
  const nm = (x) => (x.name ? `${x.name} (${x.kind})` : s(x.kind));
  return (
    <>
      {B.status === "inside" ? (
        <div className="alert bad">
          <b>The plot overlaps a burial ground.</b>
        </div>
      ) : null}
      <Kv
        rows={[
          [
            "Overlaps",
            (B.inside || []).length
              ? br(B.inside.map((x) => `${nm(x)}: ${fmt(x.overlap_m2)} m² (${x.pct}%)`))
              : "None",
          ],
          [
            `Within ${distanceText(B.near_m)}`,
            (B.near || []).length
              ? br(B.near.map((x) => `${nm(x)}: ${x.distance_m ? distanceText(x.distance_m) : "touches the plot"}`))
              : "None",
          ],
        ]}
      />
      <Src>
        {`Source: ${s(B.source)}. Small village burial grounds can be missing from this map; the A-Register (மயானம் / சுடுகாடு) is the official record.`}
      </Src>
    </>
  );
}
