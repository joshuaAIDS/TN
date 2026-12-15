// What an uploaded Patta / 1-B says, for the plot it was applied to.
import { plotIsAP } from "../../lib/stateConfig.js";
import { useStore } from "../../store/useStore.js";
import { TONE } from "../../lib/status.js";
import { aiLabel } from "../../lib/names.js";
import { ReportButton } from "../shared.jsx";
import { sameSurvey } from "../uploadLogic.js";

export default function PattaUploadResult({ p, r, hasEC, onFetchEC }) {
  const ap = plotIsAP(p, useStore((s) => s.meta));
  const P = r.patta || {};
  const fl = Object.entries(P.fields || {});
  const rows = P.rows || [];
  return (
    <>
      {!sameSurvey(P.surveys, p.survey_no) && (
        <div className={`loanbox ${TONE.adverse}`}>
          <b>
            This {ap ? "1-B / Adangal" : "Patta"} lists survey {(P.surveys || []).join(", ")}, not survey {p.survey_no}.
          </b>
          <div className="m">Check that this is the right {ap ? "extract" : "Patta"}. The report shows this warning.</div>
        </div>
      )}
      {fl.length > 0 && (
        <table className="dtab">
          <tbody>
            {fl.map(([k, v]) => (
              <tr key={k}>
                <th>{k}</th>
                <td>{String(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.length > 1 && (
        <table className="dtab">
          <tbody>
            <tr>
              {rows[0].map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
            {rows.slice(1).map((rw, i) => (
              <tr key={i}>
                {rw.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="dhint">Read by {aiLabel(r.method)}. Owner details are shown for this request only.</div>
      {!hasEC && (
        <div className="rprun">
          <b>Next: loans and owner history from the EC</b>{" "}
          {ap
            ? `The 1-B / Adangal gives the current owner. Search the EC on registration.ec.ap.gov.in by document number and year, or upload an IGRS AP EC PDF for survey ${p.survey_no}.`
            : `The Patta gives the current owner. The EC shows every sale and loan on survey ${p.survey_no}. Fetch it from tnreginet.gov.in (one captcha) and the report opens on its own.`}
        </div>
      )}
      <div className="ecbtns">
        {!hasEC && (
          <button type="button" className="dbtn" id="uFetchEC" onClick={onFetchEC}>
            {ap ? "Search EC on IGRS AP" : "Fetch EC and loans for this survey"}
          </button>
        )}
        <ReportButton />
      </div>
    </>
  );
}
