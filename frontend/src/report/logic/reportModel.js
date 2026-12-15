import { resolveChecks, byId, freshness } from "./checks.js";
import { score } from "./score.js";
import { checklists } from "./checklists.js";
import { ruleText } from "./ruleText.js";
import { reportId } from "./reportId.js";

export const NO_FACTS = Object.freeze({});

let last = null;

/**
 * Everything the report derives from one plot, its facts and the time it was opened. The last result is kept,
 * so the modal (summary request) and the page (every section) share one resolution of the checks.
 */
export function reportModel(p, facts, now) {
  const f = facts || NO_FACTS;
  if (last && last.p === p && last.f === f && last.now === now) return last.model;
  const checks = resolveChecks(p, f, now);
  const sc = score(p, f, checks);
  const model = {
    f,
    checks,
    C: byId(checks),
    sc,
    lists: checklists(checks),
    rules: ruleText(p, f, sc),
    fresh: freshness(checks),
    rid: reportId(p, now),
  };
  last = { p, f, now, model };
  return model;
}
