import { Icon } from "../bodies/ui/Icon.jsx";
import { Tag } from "../bodies/ui/Tag.jsx";
import { Toc } from "./Toc.jsx";

// "What the records show": the summary paragraph, the check counts (from the registry) and the details to confirm.
export function LandAnalysis({ summary, counts, toConfirm }) {
  return (
    <section className="rsec">
      <div className="sh">
        <div className="si">
          <Icon n="doc" />
        </div>
        <div className="st">
          <div className="eyebrow">Summary</div>
          <h2>
            What the records <em>show</em>
          </h2>
        </div>
        <div className="sb">
          <Tag cls="ok">{counts.clear} clear</Tag>
          <Tag cls={counts.issues ? "warn" : "ok"}>{counts.issues} to resolve or confirm</Tag>
          <Tag cls="grey">{counts.notChecked} not checked</Tag>
        </div>
      </div>
      <div className="sc">
        <p className="lead" id="rSum">
          {summary}
        </p>
        <h4>
          Details to confirm{" "}
          <span className="cnt" id="rTocN">
            {toConfirm.length}
          </span>
        </h4>
        <div id="rToc">
          <Toc items={toConfirm} />
        </div>
      </div>
    </section>
  );
}
