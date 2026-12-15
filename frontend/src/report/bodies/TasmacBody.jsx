import { distanceText } from "../logic/distanceText.js";
import { nOf } from "../logic/plural.js";
import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { br } from "./ui/br.jsx";
import { s } from "./ui/s.js";

export function TasmacBody({ p }) {
  const T = p.tasmac;
  if (!T || T.status === "not_loaded")
    return (
      <NotChecked
        what={
          p?.state === "AP"
            ? "retail liquor outlet locations are not loaded for Andhra Pradesh"
            : "the TASMAC shop list is not available for this area"
        }
      />
    );
  const n = T.nearest;
  const where = (x) => (x.on_plot ? "on the plot" : `${distanceText(x.distance_m)} ${s(x.direction)}`);
  const shop = (x) => (
    <>
      {`Shop ${s(x.no)}${x.mall ? " (mall)" : ""} · ${s(x.taluk)} taluk`}
      {x.address ? (
        <>
          <br />
          {x.address}
        </>
      ) : null}
    </>
  );
  const w = T.within,
    o = T.other?.within_1000,
    u = T.unlocated_trading_in_district;
  const notCounted = [
    o ? `${nOf(o, "closed, not-trading or unconfirmed shop")} within 1 km` : "",
    u ? `${nOf(u, "operating shop")} in this district with no published position` : "",
  ].filter(Boolean);
  return (
    <>
      {n && n.conf !== "ok" ? (
        <div className="alert">
          <b>The mapped position of the nearest shop is in doubt:</b> {(n.warn || []).map(s).join("; ")}. Its distance
          may be wrong; confirm on site.
        </div>
      ) : null}
      <Kv
        rows={[
          [
            "Nearest operating shop",
            n ? (
              <>
                <b>{where(n)}</b> · {shop(n)}
              </>
            ) : (
              `None within ${distanceText(T.look_m)}`
            ),
          ],
          ...(T.nearby || []).slice(1).map((x, i) => [
            `Next nearest (${i + 2})`,
            <>
              {where(x)} · {shop(x)}
              {x.conf !== "ok" ? " · position in doubt" : ""}
            </>,
          ]),
          [
            "Operating shops within",
            <>
              500 m: <b>{w?.["500"] ?? "–"}</b> · 1 km: <b>{w?.["1000"] ?? "–"}</b> · 2 km: <b>{w?.["2000"] ?? "–"}</b> · 5 km:{" "}
              <b>{w?.["5000"] ?? "–"}</b>
            </>,
          ],
          ["Not counted", notCounted.length ? br(notCounted) : undefined],
          [
            "Positions in doubt",
            T.uncertain
              ? `${nOf(T.uncertain, "shop")} within ${distanceText(T.uncertain_m)} ${T.uncertain === 1 ? "has" : "have"} a position in doubt, so the counts above may be off`
              : undefined,
          ],
        ]}
      />
      <Src>{`Source: ${s(T.source)}. ${s(T.note)} Confirm on site before relying on a distance.`}</Src>
    </>
  );
}
