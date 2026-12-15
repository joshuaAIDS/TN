import { Icon } from "../bodies/ui/Icon.jsx";
import { Tag } from "../bodies/ui/Tag.jsx";
import { STATUS_CLASS, STATUS_TEXT } from "../logic/checkStatus.js";
import { dateTime } from "../logic/dates.js";

export function Coverage({ checks, notCovered }) {
  return (
    <section className="rsec" id="coverage">
      <div className="sh">
        <div className="si">
          <Icon n="check" />
        </div>
        <div className="st">
          <div className="eyebrow">What was checked, and when</div>
          <h2>
            Coverage of this <em>report</em>
          </h2>
        </div>
      </div>
      <div className="sc">
        <table className="tb cov">
          <tbody>
            <tr>
              <th>Check</th>
              <th>Status</th>
              <th>Finding</th>
              <th>Record and date</th>
            </tr>
            {checks.map((c) => (
              <tr key={c.id}>
                <td>{c.label}</td>
                <td>
                  <Tag cls={STATUS_CLASS[c.status]}>{STATUS_TEXT[c.status]}</Tag>
                </td>
                <td>{c.finding}</td>
                <td>
                  {c.source}
                  {c.checkedAt ? <small> · {dateTime(c.checkedAt)}</small> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <h4 id="notCovered">
          Not covered by this report <span className="cnt">{notCovered.length}</span>
        </h4>
        <ul className="nocov">
          {notCovered.map((n) => (
            <li key={n.coveredBy}>{n.label}</li>
          ))}
        </ul>
        <div className="m">These are not checked at all. Ask your advocate to cover them before you pay an advance.</div>
      </div>
    </section>
  );
}
