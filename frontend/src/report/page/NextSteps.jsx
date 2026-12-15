import { Icon } from "../bodies/ui/Icon.jsx";

export function NextSteps({ steps }) {
  return (
    <section className="rsec">
      <div className="sh">
        <div className="si">
          <Icon n="arrow" />
        </div>
        <div className="st">
          <div className="eyebrow">Before you pay</div>
          <h2>
            Recommended <em>next steps</em>
          </h2>
        </div>
      </div>
      <div className="sc">
        <ol className="steps" id="rSteps">
          {steps.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ol>
      </div>
    </section>
  );
}
