import { CLEAR, ADVERSE, NOT_CHECKED, CRITICAL, MODERATE } from "./checkStatus.js";

// Rules are tried in order and the first that applies wins. They read only the checks, the score level and the hard
// stops, so the verdict cannot disagree with the flags or the level.
export const VERDICTS = {
  stop: { id: "stop", label: "Do not proceed", cls: "bad" },
  resolve: { id: "resolve", label: "Resolve before paying an advance", cls: "warn" },
  inconclusive: { id: "inconclusive", label: "Not conclusive", cls: "na" },
  clear: { id: "clear", label: "No blocking issue found in the records checked", cls: "good" },
};

/** Written rules, printed in "How this score is calculated". */
export const VERDICT_RULES = [
  { name: VERDICTS.stop.label, text: "Any critical issue: notified for road acquisition, listed as Waqf or HR&CE temple land, classified as restricted land (poramboke, government, temple, water body, burial ground or Bhoodan), or a pending court case naming a party who is likely the same person." },
  { name: VERDICTS.resolve.label, text: "Any other issue found (for example an open loan, an owner who differs from the EC, an HT line, a large map overlap, a high flood hazard, or mapped railway or defence land on the plot), or any hard stop." },
  { name: VERDICTS.inconclusive.label, text: "No issue found, but a key record is missing or incomplete: the EC with its loans read, an EC period of 30 years or more, or a patta owner who matches the latest EC buyer." },
  { name: `${VERDICTS.resolve.label} (open points)`, text: "Key records are complete, but a point marked “Confirm” of moderate severity remains, or the score level is MEDIUM or HIGH." },
  { name: VERDICTS.clear.label, text: "Only when the EC covers 30 years or more with its loans read, the patta owner matches the latest EC buyer, no check found an issue, no hard stop applies, no moderate point is open, and the score level is LOW. Checks not done are listed as not checked; this verdict says nothing about them." },
];

const KEY_FULL = ["ec_coverage", "owner_match"];

/** { id, label, cls, reasons, factReasons (the reasons without personal names) }. */
export function verdict(checks, level, hardStops) {
  const adverse = checks.filter((c) => c.status === ADVERSE);
  const pick = (v, list) => ({
    ...v,
    reasons: list.map((c) => c.finding ?? c.label),
    factReasons: list.map((c) => c.factFinding ?? c.finding ?? c.label),
  });
  const critical = adverse.filter((c) => c.severity === CRITICAL);
  if (critical.length) return pick(VERDICTS.stop, critical);
  if (adverse.length || hardStops.length) return pick(VERDICTS.resolve, adverse.length ? adverse : hardStops);
  const missing = checks.filter((c) => c.key && (c.status === NOT_CHECKED || (KEY_FULL.includes(c.id) && c.status !== CLEAR)));
  if (missing.length) return pick(VERDICTS.inconclusive, missing);
  const open = checks.filter((c) => c.severity === MODERATE);
  if (open.length || level !== "LOW")
    return open.length ? pick(VERDICTS.resolve, open) : pick(VERDICTS.resolve, [{ label: `The score level is ${level}` }]);
  return pick(VERDICTS.clear, []);
}
