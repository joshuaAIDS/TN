import { fmtIN as fmt } from "../../lib/format.js";
import { distanceText } from "../logic/distanceText.js";
import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { br } from "./ui/br.jsx";
import { s } from "./ui/s.js";

export function WaterBody({ p }) {
  const W = p.water;
  if (!W || W.status === "not_loaded")
    return (
      <NotChecked
        what={
          "the water bodies map is not available for this area" + (p.geometry ? "" : ", and this plot is not on the map")
        }
      />
    );
  const nm = (x) => (x.name ? `${x.name} (${x.kind})` : s(x.kind));
  return (
    <>
      {W.status === "inside" ? (
        <div className="alert bad">
          <b>The plot overlaps a water body.</b> Water bodies cannot be bought or built on.
        </div>
      ) : null}
      <Kv
        rows={[
          [
            "Overlaps",
            (W.inside || []).length
              ? br(W.inside.map((x) => `${nm(x)}: ${fmt(x.overlap_m2)} m² (${x.pct}%)`))
              : "None",
          ],
          [
            `Within ${distanceText(W.near_m)}`,
            (W.near || []).length ? br(W.near.map((x) => `${nm(x)}: ${distanceText(x.distance_m)}`)) : "None",
          ],
          ["Nearest", W.nearest ? `${nm(W.nearest)}, ${distanceText(W.nearest.distance_m)}` : "None within 500 m"],
        ]}
      />
      {(W.inside || []).length && W.inside.every((x) => x.pct < 10) ? (
        <Src>
          The overlap is small; it can be the water map and the survey map not lining up. Check on the ground.
        </Src>
      ) : null}
      <Src>
        {`Source: ${s(W.source)}. This is a map check, not a government record: small, dry or filled-in tanks can be missing and edges can be 5–20 m off. The A-Register or TSLR classification is the official answer.`}
      </Src>
    </>
  );
}
