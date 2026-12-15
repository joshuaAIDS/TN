import { Card } from "../../bodies/ui/Card.jsx";
import { NotChecked } from "../../bodies/ui/NotChecked.jsx";
import { LEVEL_TEXT, VERDICT_TEXT, searchLabel } from "../../../docs/ecourtsLogic.js";
import { StatusTag } from "../StatusTag.jsx";
import { dateTime } from "../../logic/dates.js";
import { nOf } from "../../logic/plural.js";

function Search({ s }) {
  return (
    <div className="ecs">
      <h4>{searchLabel(s)}</h4>
      <div className="src">
        {VERDICT_TEXT[s.verdict] || s.verdict} · {nOf(s.counts?.cases ?? (s.cases || []).length, "case")} listed
        {s.truncated ? " (list cut off)" : ""} · checked {dateTime(s.fetched_at)} · {s.source}
      </div>
      {(s.cases || []).length ? (
        <table className="tb">
          <tbody>
            <tr>
              <th>Case and CNR</th>
              <th>Court</th>
              <th>Parties</th>
              <th>Status</th>
              <th>Next hearing</th>
              <th>Match</th>
            </tr>
            {s.cases.map((c, i) => (
              <tr key={c.cnr || i}>
                <td>
                  {c.case || [c.case_type, c.case_no, c.case_year].filter(Boolean).join(" ")}
                  {c.cnr ? <small> · CNR {c.cnr}</small> : null}
                </td>
                <td>{c.court || "–"}</td>
                <td>
                  {c.petitioner || "–"} <small>v.</small> {c.respondent || "–"}
                </td>
                <td>{c.status || "–"}</td>
                <td>{c.next_hearing || "–"}</td>
                <td>
                  {LEVEL_TEXT[c.match?.level] || "–"}
                  {c.match?.reason ? <small> · {c.match.reason}</small> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

export function EcourtsCard({ f, c }) {
  const searches = f.ecourts?.searches || [];
  return (
    <Card ic="doc" title="Court cases" sub="eCourts party-name searches (district courts)" badge={<StatusTag c={c} />}>
      {searches.length ? (
        <>
          <p className="lead">{c.finding}.</p>
          {searches.map((s) => (
            <Search s={s} key={`${s.party_name}|${s.complex}|${s.year}`} />
          ))}
          <div className="m">
            Each search covers one name, one court complex and one registration year. Names, courts and years not listed
            here were not searched, and the High Court is not included.
          </div>
        </>
      ) : (
        <NotChecked what="no eCourts search has been run for the people named in the patta or the EC" />
      )}
    </Card>
  );
}
