import { Icon } from "../bodies/ui/Icon.jsx";
import { Tag } from "../bodies/ui/Tag.jsx";
import { CRITICAL, MINOR, MODERATE, SEVERITIES, STATUS_CLASS, STATUS_TEXT } from "../logic/checkStatus.js";
import { dateTime } from "../logic/dates.js";

const HEADING = { [CRITICAL]: "Critical", [MODERATE]: "Moderate", [MINOR]: "Minor" };

function Flag({ c }) {
  return (
    <div className={`flag ${STATUS_CLASS[c.status]}`}>
      <div className="ft">
        <b>{c.finding}</b>
        <Tag cls={STATUS_CLASS[c.status]}>{STATUS_TEXT[c.status]}</Tag>
      </div>
      {c.action ? (
        <p>
          <span className="lbl">What to do</span> {c.action}
        </p>
      ) : null}
      <div className="src">
        Record: {c.source}
        {c.checkedAt ? ` · checked ${dateTime(c.checkedAt)}` : ""}
      </div>
    </div>
  );
}

export function RedFlags({ flags }) {
  return (
    <section className="rsec" id="redFlags">
      <div className="sh">
        <div className="si">
          <Icon n="alert" />
        </div>
        <div className="st">
          <div className="eyebrow">Issues found and points to confirm</div>
          <h2>
            Red <em>flags</em>
          </h2>
        </div>
      </div>
      <div className="sc">
        {flags.length ? (
          SEVERITIES.map((sev) => {
            const list = flags.filter((c) => c.severity === sev);
            return list.length ? (
              <div className={`fgroup ${sev}`} key={sev}>
                <h4>
                  {HEADING[sev]} <span className="cnt">{list.length}</span>
                </h4>
                {list.map((c) => (
                  <Flag c={c} key={c.id} />
                ))}
              </div>
            ) : null;
          })
        ) : (
          <div className="m">No issue or open point was found in the records checked. Checks that were not done are listed under Coverage.</div>
        )}
      </div>
    </section>
  );
}
