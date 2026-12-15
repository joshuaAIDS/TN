import { CLEAR, NOT_CHECKED } from "./checkStatus.js";
import { notCovered, redFlags } from "./checks.js";

/** The coverage lists, read from the resolved checks: clear, issues (most serious first), not checked, not covered. */
export function checklists(checks) {
  return {
    clear: checks.filter((c) => c.status === CLEAR),
    issues: redFlags(checks),
    notChecked: checks.filter((c) => c.status === NOT_CHECKED),
    notCovered: notCovered(checks),
  };
}
