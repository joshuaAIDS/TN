import { distanceText } from "../logic/distanceText.js";
import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { s } from "./ui/s.js";

export function NuisanceBody({ p }) {
  const N = p.nearby;
  if (!N || N.status === "not_loaded")
    return <NotChecked what="landfills and industrial areas, because the OpenStreetMap layer is not available for this area" />;
  const W = N.warnings || [];
  const lf = N.places.landfill?.items?.[0],
    ind = N.places.industrial?.items?.[0];
  return (
    <>
      {W.length ? (
        <div className="alert bad">
          <b>
            {W.map((w) => `${s(w.label)} ${w.inside ? "touches the plot" : distanceText(w.m) + " away"}`).join("; ")}.
          </b>{" "}
          Expect smell, dust, traffic or noise; check on site.
        </div>
      ) : null}
      <Kv
        rows={[
          [
            "Nearest landfill / dump yard",
            lf ? `${distanceText(lf.km * 1000)}${lf.name ? " · " + lf.name : ""}` : "None within 3 km",
          ],
          [
            "Nearest industrial area",
            ind ? `${distanceText(ind.km * 1000)}${ind.name ? " · " + ind.name : ""}` : "None within 2 km",
          ],
        ]}
      />
      <Src>
        {`Source: ${s(N.source)}. A mapped industrial area is not a measure of pollution; ask TNPCB about specific industries.`}
      </Src>
    </>
  );
}
