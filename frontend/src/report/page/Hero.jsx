import { fmtIN as fmt } from "../../lib/format.js";
import { ScoreBlock } from "../bodies/ui/ScoreBlock.jsx";
import { dateTime } from "../logic/dates.js";
import { areaUnits, surveyLabel } from "../logic/plot.js";
import { Freshness } from "./Freshness.jsx";

// Title block: survey heading, intro line, four key facts, when each record was fetched, and the risk score.
export function Hero({ p, onMap, now, rid, sc, fresh }) {
  const { sqft, acres } = areaUnits(p);
  const survey = surveyLabel(p);
  const ap = p.state === "AP";
  return (
    <div className="hero">
      <div className="hl">
        <div className="eyebrow">
          PlotChoice land report · {p.district || "district not stated"} · {ap ? "Andhra Pradesh" : "Tamil Nadu"}
        </div>
        <h1>
          Survey {survey}, <em>{p.village}.</em>
        </h1>
        <p className="intro">
          {`S.No. ${survey}, ${p.village} village${p.all_surveys && p.all_surveys.includes(",") ? ` (surveys ${p.all_surveys})` : ""}${p.taluk ? `, ${p.taluk} ${ap ? "mandal" : "taluk"}` : ""}${p.district ? `, ${p.district} district` : ""}. Prepared on ${dateTime(now)} from ${onMap ? "the public records listed below" : "the uploaded document only (plot not on the map)"}.`}
        </p>
        <div className="facts">
          <div>
            <span>Area</span>
            {onMap ? (
              <>
                <b>{fmt(sqft)} sq ft</b>
                <i>{acres.toFixed(2)} acre</i>
              </>
            ) : (
              <>
                <b>–</b>
                <i>not on the map</i>
              </>
            )}
          </div>
          <div>
            <span>Village</span>
            <b>{p.village}</b>
            <i>{onMap ? "LGD " + p.lgd : "from the document"}</i>
          </div>
          <div>
            <span>{ap ? "Mandal" : "Taluk"}</span>
            <b>{p.taluk}</b>
            <i>{p.district}</i>
          </div>
          <div>
            <span>Report</span>
            <b>{rid.slice(3)}</b>
            <i>Reference</i>
          </div>
        </div>
        <Freshness items={fresh} />
      </div>
      <ScoreBlock n={sc.total} level={sc.level} />
    </div>
  );
}
