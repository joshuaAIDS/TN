import { Icon } from "../bodies/ui/Icon.jsx";
import { VERDICTS } from "../logic/verdict.js";

const FALLBACK_STEP =
  "Obtain certified copies of the title deeds and patta, a full-period EC and an advocate's opinion before paying an advance.";

/**
 * The first screen, at most seven lines: verdict, why, the main risks, what to do next and how much was checked.
 * `flags`: issues, most serious first; `gaps`: the number of matters this report does not cover.
 */
export function QuickSummary({ v, flags, notChecked, total, gaps }) {
  const risks = flags.slice(0, 3);
  const steps = [...new Set([...flags, ...notChecked.filter((c) => c.key)].map((c) => c.action).filter(Boolean))];
  const next = (steps.length ? steps : [FALLBACK_STEP]).slice(0, risks.length > 2 ? 1 : 2);
  return (
    <section className={`verdict ${v.cls}`} id="quickSummary">
      <div className="vi">
        <Icon n={v.id === VERDICTS.clear.id ? "check" : "alert"} />
      </div>
      <div>
        <div className="eyebrow">Quick summary</div>
        <h2 id="rHead">{v.label}</h2>
        <ul className="qs">
          {v.reasons.length ? (
            <li>
              <span className="lbl">Why</span> {v.reasons.slice(0, 2).join("; ")}.
            </li>
          ) : null}
          {risks.length ? (
            risks.map((c) => (
              <li key={c.id}>
                <span className="lbl">Risk</span> {c.finding}.
              </li>
            ))
          ) : (
            <li>
              <span className="lbl">Risks</span> None found in the records checked.
            </li>
          )}
          {next.map((s) => (
            <li key={s}>
              <span className="lbl">Next</span> {s}
            </li>
          ))}
          <li>
            <span className="lbl">Coverage</span> {total - notChecked.length} of {total} checks done. {gaps} other matters are
            outside this report; see “Not covered by this report”.
          </li>
        </ul>
      </div>
    </section>
  );
}
