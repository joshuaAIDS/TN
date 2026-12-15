import { SCORE_RULES } from "../logic/scoreConfig.js";
import { VERDICT_RULES } from "../logic/verdict.js";

const Rules = ({ rules }) => (
  <ul>
    {rules.map((r) => (
      <li key={r.name}>
        <b>{r.name}.</b> {r.text}
      </li>
    ))}
  </ul>
);

// The full scoring and verdict rules, so a reader can see exactly how the result was reached.
export function ScoreRules() {
  return (
    <section id="scoreRules">
      <h3>How this score is calculated</h3>
      <p className="m">
        The score, the hard stops and the verdict are set by fixed rules from the records above. The summary wording
        cannot change them, and it is replaced by standard wording if it disagrees with them.
      </p>
      <Rules rules={SCORE_RULES} />
      <h3>How the verdict is chosen</h3>
      <p className="m">The first rule that applies sets the verdict.</p>
      <Rules rules={VERDICT_RULES} />
    </section>
  );
}
