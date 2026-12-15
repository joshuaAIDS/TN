import { useContext } from "react";
import { Icon } from "./Icon.jsx";
import { SecContext } from "../../page/SecContext.jsx";

// A report section: eyebrow, heading (its last word in the accent colour) and an optional status tag.
// data-sec (from <Sec id>) lets "Download separately" print this section on its own.
export function Card({ ic, title, sub, badge, children }) {
  const sec = useContext(SecContext);
  const w = String(title).split(" "),
    last = w.pop();
  return (
    <section className="rsec" data-sec={sec || undefined}>
      <div className="sh">
        <div className="si">
          <Icon n={ic} />
        </div>
        <div className="st">
          {sub ? <div className="eyebrow">{sub}</div> : null}
          <h2>
            {w.join(" ")} <em>{last}</em>
          </h2>
        </div>
        {badge ? <div className="sb">{badge}</div> : null}
      </div>
      <div className="sc">{children}</div>
    </section>
  );
}
