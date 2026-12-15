import { TONE } from "../../lib/status.js";
import { kmText, plural } from "../../lib/format.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";
import NotLoaded from "../parts/NotLoaded.jsx";

/** `onShow` flies the map to the plot and the nearest shop (needs the store's mapApi + the plot centroid) */
export function tasmacCheck(t, onShow) {
  if (!t) return null;
  if (t.status === "not_loaded")
    return {
      tone: TONE.none,
      cls: "rw small",
      body: <NotLoaded what="TASMAC shop distance" cmd="python backend/tools/build_tasmac.py" />,
    };
  const n = t.nearest;
  const shop = (x) => `Shop ${x.no}${x.mall ? " (mall)" : ""}, ${x.taluk} taluk`;
  const where = (x) => (x.on_plot ? "on the plot" : `${kmText(x.distance_m)} ${x.direction}`);
  const close = !!n && n.distance_m <= 500;
  const o = t.other.within_1000;
  const u = t.unlocated_trading_in_district;
  return {
    tone: close ? TONE.confirm : TONE.clear,
    cls: "rw small",
    body: (
      <>
        {n ? (
          <>
            <Title>{n.on_plot ? "A TASMAC shop is mapped on this plot" : "Nearest TASMAC shop: " + where(n)}</Title>
            <div>
              {shop(n)}
              {n.address ? " · " + n.address : ""}
            </div>
            <div>
              Operating shops within 500 m: <b>{t.within["500"]}</b> · 1 km: <b>{t.within["1000"]}</b> · 2 km:{" "}
              <b>{t.within["2000"]}</b> · 5 km: <b>{t.within["5000"]}</b>
            </div>
            {n.conf !== "ok" ? (
              <Note>
                Take care: the position of this shop is in doubt ({n.warn.join("; ")}), so the distance to it may be
                wrong.
              </Note>
            ) : null}
            {t.nearby.slice(1).map((x, i) => (
              <div key={i}>
                {where(x)} · {shop(x)}
                {x.conf !== "ok" ? " · position in doubt" : ""}
              </div>
            ))}
          </>
        ) : (
          <Title>No operating TASMAC shop within {t.look_m / 1000} km</Title>
        )}
        {n?.link ? (
          <Note>
            <a
              href="#"
              id="tasmacShow"
              onClick={(ev) => {
                ev.preventDefault();
                onShow?.(n);
              }}
            >
              Show this plot and the nearest shop on the map
            </a>
          </Note>
        ) : null}
        {t.uncertain ? (
          <Note>
            {t.uncertain} {plural(t.uncertain, "shop", "shops")} within {t.uncertain_m / 1000} km{" "}
            {plural(t.uncertain, "has", "have")} a position in doubt, so the counts above may be off.
          </Note>
        ) : null}
        {o ? (
          <Note>
            {o} closed, not-trading or unconfirmed TASMAC {plural(o, "shop", "shops")} within 1 km {plural(o, "is", "are")}{" "}
            not counted.
          </Note>
        ) : null}
        {u ? (
          <Note>
            {u} operating {plural(u, "shop", "shops")} in this district {plural(u, "has", "have")} no published position and
            could not be measured.
          </Note>
        ) : null}
        <Note>
          {t.note} {t.source}.
        </Note>
      </>
    ),
  };
}
