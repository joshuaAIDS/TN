import { Kv } from "../../bodies/ui/Kv.jsx";
import { NotChecked } from "../../bodies/ui/NotChecked.jsx";
import { pattaSurveyMismatch } from "../../logic.js";
import { dateTime } from "../../logic/dates.js";

export function PattaBody({ p, f }) {
  const ap = p?.state === "AP";
  if (!f.patta)
    return (
      <NotChecked
        what={
          ap
            ? "the 1-B / Adangal record was not read from meebhoomi.ap.gov.in or uploaded"
            : "the patta was not read from eservices.tn.gov.in or uploaded"
        }
      />
    );
  const fl = Object.entries(f.patta.fields || {});
  const pm = pattaSurveyMismatch(f.patta, p);
  const prow = (f.patta.rows || []).filter((r) => Array.isArray(r) && r.length > 2).length
    ? f.patta.rows.filter((r) => r.length > 2)
    : null;
  return (
    <>
      {pm ? (
        <div className="alert warn">
          <b>
            This patta lists survey {f.patta.surveys.join(", ")}, but this plot is survey {p.survey_no}.
          </b>{" "}
          Check that the right patta was used.
        </div>
      ) : null}
      <div className="src">
        {f.patta.source === "upload"
          ? `Source: ${ap ? "1-B / Adangal" : "patta"} uploaded by the user (“${f.patta.filename || "file"}”)`
          : f.patta.source === "tslr"
            ? "Source: TSLR extract, Town Survey Land Register (eservices.tn.gov.in)"
            : f.patta.source === "tngis"
              ? "Source: TNGIS GI Viewer (revenue records)"
              : ap
                ? "Source: Revenue Department (meebhoomi.ap.gov.in)"
                : "Source: Revenue Department (eservices.tn.gov.in)"}{" "}
        · checked {dateTime(f.patta.when)}
      </div>
      {fl.length ? <Kv rows={fl.map(([k, v]) => [k, String(v ?? "")])} /> : null}
      {prow ? (
        <table className="tb">
          <tbody>
            {prow.map((r, i) => (
              <tr key={i}>
                {r.map((c, k) => (i === 0 && f.patta.source === "upload" ? <th key={k}>{c}</th> : <td key={k}>{c}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {f.tngis?.guideline ? (
        <div className="src">
          <b>Guideline value (TNGIS):</b> {f.tngis.guideline.replace(/\s+/g, " ").slice(0, 300)}
        </div>
      ) : null}
      {f.patta.view_url ? (
        <div className="noprint">
          <a className="text-link" href={f.patta.view_url} target="_blank" rel="noreferrer">
            Open the patta
          </a>
        </div>
      ) : null}
    </>
  );
}
