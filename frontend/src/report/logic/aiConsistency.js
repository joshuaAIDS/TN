import { ADVERSE } from "./checkStatus.js";
import { VERDICTS } from "./verdict.js";

// The rules set the verdict; the summary model only words it. Its text is rejected when it reads more reassuring
// than the verdict, more alarming than a "no blocking issue" verdict, or claims an adverse check is clear.
const REASSURING =
  /\b(no (significant |major |serious |blocking |legal )?(risks?|issues?|concerns?|problems?|defects?)|no blocking|low risk|safe( to (buy|purchase|proceed))?|all clear|clear title|clean title|good to buy|nothing to worry|no red flags?|proceed with confidence|go ahead)\b|பிரச்சினை(யும்)? இல்லை|பாதுகாப்பான/i;
const ALARMING = /\b(high risk|very risky|dangerous|avoid|do not (buy|proceed)|don't buy|fraud|serious problem)\b/i;

/** Why the text contradicts the verdict or a check (a short reason), or "" when it is consistent. */
export function contradiction({ verdict, checks }, ...texts) {
  const t = texts.filter(Boolean).join(" ");
  if (!t) return "";
  const adverse = checks.filter((c) => c.status === ADVERSE);
  if (verdict.id === VERDICTS.clear.id) {
    if (ALARMING.test(t)) return "alarming wording for a no-blocking-issue verdict";
  } else if (REASSURING.test(t)) return `reassuring wording for the verdict “${verdict.label}”`;
  const denied = adverse.find((c) => c.deny?.test(t));
  return denied ? `claims “${denied.label}” is clear` : "";
}
