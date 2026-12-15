// Where the plot is, its size, the adjoining surveys and the sub-division used for the records.
import { fmtIN } from "../lib/format.js";
import { subdistrictLabel } from "../lib/stateConfig.js";
import { goTo } from "../map/navigation.js";
import { useStore } from "../store/useStore.js";
import SubdivPicker from "./SubdivPicker.jsx";

const SQM_PER_ACRE = 4046.86;

/** "1,214 m² · 0.30 acres · 30.0 cents · 0.12 ha" */
export function areaText(sqm) {
  const acres = sqm / SQM_PER_ACRE;
  return `${fmtIN(sqm)} m² · ${acres.toFixed(2)} acres · ${(acres * 100).toFixed(1)} cents · ${(sqm / 10000).toFixed(2)} ha`;
}

function Place({ k, v, lgd }) {
  return (
    <div className="card">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
      <div className="c">LGD {lgd}</div>
    </div>
  );
}

const SIDES = [
  ["north", "North"],
  ["east", "East"],
  ["south", "South"],
  ["west", "West"],
];

function SurveyButtons({ p, list }) {
  return list.map((n) => (
    <button type="button" key={n} data-s={n} onClick={() => goTo(p.lgd, n)}>
      {n}
    </button>
  ));
}

/** adjoining surveys by side when the map server gives them, else as one list */
function Adjoining({ p }) {
  const b = p.boundaries;
  if (!b || !p.neighbours.length)
    return (
      <div className="row nb">
        <b>Adjoining surveys</b>{" "}
        <span id="iNb">{p.neighbours.length ? <SurveyButtons p={p} list={p.neighbours} /> : "—"}</span>
      </div>
    );
  return (
    <div className="row nb">
      <b>Adjoining surveys</b>
      <dl className="sides" id="iNb">
        {SIDES.map(([k, label]) => (
          <div key={k}>
            <dt>{label}</dt>
            <dd>{b[k]?.length ? <SurveyButtons p={p} list={b[k]} /> : "—"}</dd>
          </div>
        ))}
      </dl>
      <small className="sides-note">
        Sides from the map boundaries. Confirm them against the FMB sketch and the sale deed.
      </small>
    </div>
  );
}

export default function PlotDetails({ p }) {
  const meta = useStore((s) => s.meta);
  return (
    <>
      <div className="cards">
        <Place k="District" v={p.district} lgd={p.lgd_district} />
        <Place k={subdistrictLabel(meta, p)} v={p.taluk} lgd={p.lgd_taluk} />
        <Place k="Village" v={p.village} lgd={p.lgd} />
      </div>
      <div className="grid">
        <div>
          <div className="k">Survey number</div>
          <div className="v big">{p.survey_no}</div>
        </div>
        <div>
          <div className="k">Sub-division (map)</div>
          <div className="v">{p.subdiv || "—"}</div>
        </div>
        <div>
          <div className="k">Centroid</div>
          <div className="v" style={{ fontSize: 12 }}>
            {p.centroid.join(", ")}
          </div>
        </div>
      </div>
      <div className="row">
        <b>Area (from boundary)</b> <span>{areaText(p.area_sqm)}</span>
      </div>
      <Adjoining p={p} />
      <SubdivPicker p={p} />
    </>
  );
}
