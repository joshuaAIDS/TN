// One eCourts party-name search: the verdict, what was searched, and every case with its match level.
import { fmtWhen, plural } from "../lib/format.js";
import { LEVEL_TEXT, VERDICT_CLASS, VERDICT_TEXT, searchLabel } from "./ecourtsLogic.js";

function CaseRow({ c }) {
  return (
    <tr>
      <td>
        {c.case}
        {c.cnr && (
          <>
            <br />
            <small>CNR {c.cnr}</small>
          </>
        )}
      </td>
      <td>{c.court}</td>
      <td>
        {c.petitioner}
        <br />
        <small>versus</small> {c.respondent}
      </td>
      <td>
        {c.status || "Not stated"}
        {c.next_hearing && (
          <>
            <br />
            <small>Next hearing {c.next_hearing}</small>
          </>
        )}
      </td>
      <td>
        <span className={`ecmatch ${c.match.level}`}>{LEVEL_TEXT[c.match.level]}</span>
        <br />
        <small>
          {c.match.reason}
          {c.match.level !== "none" && c.match.source ? ` (${c.match.source}: ${c.match.party})` : ""}
        </small>
      </td>
    </tr>
  );
}

export default function EcourtsResult({ s }) {
  const n = s.counts?.cases ?? s.cases.length;
  return (
    <>
      <div className={`loanbox ${VERDICT_CLASS[s.verdict]}`}>
        <b>{VERDICT_TEXT[s.verdict]}</b>
        <div className="m">
          {searchLabel(s)}. {n} {plural(n, "case", "cases")} listed. Source: {s.source}, fetched {fmtWhen(s.fetched_at)}.
          {s.truncated ? " Only the first cases are shown; narrow the name." : ""} A search covers one name, one
          registration year and one court complex only.
        </div>
      </div>
      {s.cases.length > 0 && (
        <table className="dtab">
          <tbody>
            <tr>
              <th>Case</th>
              <th>Court</th>
              <th>Parties</th>
              <th>Status</th>
              <th>Match</th>
            </tr>
            {s.cases.map((c, i) => (
              <CaseRow key={c.cnr || i} c={c} />
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
