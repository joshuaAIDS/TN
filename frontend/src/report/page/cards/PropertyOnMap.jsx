import { fmtIN as fmt } from "../../../lib/format.js";
import { Card } from "../../bodies/ui/Card.jsx";
import { Kv } from "../../bodies/ui/Kv.jsx";
import { PlotSketch } from "../../bodies/PlotSketch.jsx";
import { StatusTag } from "../StatusTag.jsx";
import { areaUnits, recordsLabel, surveyLabel } from "../../logic/plot.js";
import { sameSub } from "../../../lib/subdiv.js";

const SIDES = [
  ["north", "North"],
  ["east", "East"],
  ["south", "South"],
  ["west", "West"],
];

/** four boundary rows when the map server gives sides, else one row of neighbouring surveys */
const boundaryRows = (p) =>
  p.boundaries
    ? SIDES.map(([k, label]) => [
        `${label} boundary`,
        (p.boundaries[k] || []).map((n) => `S.No. ${n}`).join(", ") || "–",
      ])
    : [["Neighbouring surveys", (p.neighbours || []).join(", ") || "–"]];

function SurveyNumber({ p, f }) {
  const tngisSub = f.tngis?.info?.subdiv;
  if (tngisSub)
    return (
      <>
        {p.survey_no}/{tngisSub} <small>(sub-division from TNGIS)</small>
      </>
    );
  if (f.subdiv_used && !sameSub(f.subdiv_used, p.subdiv))
    return (
      <>
        {recordsLabel(p, f)} <small>(records; the map shows {surveyLabel(p)})</small>
      </>
    );
  return surveyLabel(p);
}

// Property identification for a plot that is on the map: key facts + the neighbourhood sketch.
export function PropertyOnMap({ p, f, c }) {
  const { sqft, acres } = areaUnits(p);
  return (
    <Card ic="plot" title="Property identification" sub="Plot details and location" badge={<StatusTag c={c} />}>
      <div className="two">
        <Kv
          rows={[
            ["Survey number", <SurveyNumber p={p} f={f} />],
            [
              "ULPIN",
              f.tngis?.info?.ulpin ? (
                <>
                  {f.tngis.info.ulpin} <small>(unique land parcel ID)</small>
                </>
              ) : (
                ""
              ),
            ],
            [
              "Village",
              <>
                {p.village} <small>LGD {p.lgd}</small>
              </>,
            ],
            [p.state === "AP" ? "Mandal" : "Taluk", p.taluk],
            ["District", p.district],
            [
              "Revenue codes",
              p.rev_codes?.district ? `${p.rev_codes.district} / ${p.rev_codes.taluk} / ${p.rev_codes.village}` : "",
            ],
            [
              "Area (map)",
              `${fmt(p.area_sqm)} m² · ${fmt(sqft)} sq ft · ${acres.toFixed(2)} acre · ${(acres * 100).toFixed(1)} cents`,
            ],
            ["Centre point", p.centroid.join(", ")],
            ...boundaryRows(p),
          ]}
        />
        <figure className="sk">
          <div id="rSketch">
            <PlotSketch p={p} />
          </div>
          <figcaption>Plot and neighbouring surveys · {p.state === "AP" ? "APSAC" : "TNGIS"} boundaries</figcaption>
        </figure>
      </div>
      <div className="m">
        Boundary and area are from the {p.state === "AP" ? "APSAC" : "TNGIS"} digital cadastral map. They are an aid, not legal proof, and may
        differ from the recorded extent.
      </div>
    </Card>
  );
}
