// What the record tiles of the plot panel say once something is known about the plot: {tone, text}, where tone is
// a lib/status.js value ("" while nothing has been fetched).
import { TONE } from "../lib/status.js";
import { VERDICT_CLASS, ecourtsStatus } from "./ecourtsLogic.js";

export const AREG_TXT = {
  restricted: "Restricted land",
  private: "Private (ryotwari)",
  check: "Check land type",
  unknown: "Land type unclear",
};

/** A-Register verdict -> tone; anything not clearly private or restricted needs a person to confirm */
export const AREG_TONE = { restricted: TONE.adverse, private: TONE.clear };
export const aregTone = (verdict) => AREG_TONE[verdict] || TONE.confirm;

export function loanTile(F) {
  if (!F?.loans) return { tone: "", text: "Loans in EC" };
  const n = F.loans.open_loans || 0;
  return n
    ? { tone: TONE.adverse, text: `${n} open loan${n > 1 ? "s" : ""}` }
    : { tone: TONE.clear, text: "No open loans" };
}

export function aregTile(F) {
  const L = F?.areg?.land;
  if (!L) return { tone: "", text: "Land type" };
  return { tone: aregTone(L.verdict), text: AREG_TXT[L.verdict] || "A-Register" };
}

const WAQF = {
  waqf: { tone: TONE.adverse, text: "Waqf land" },
  check: { tone: TONE.confirm, text: "Waqf: confirm" },
};

export function waqfTile(F) {
  const r = F?.waqf;
  if (!r) return { tone: "", text: "Waqf land" };
  return WAQF[r.status] || { tone: TONE.clear, text: "Not Waqf-listed" };
}

const HRCE = {
  hrce: { tone: TONE.adverse, text: "Temple land" },
  check: { tone: TONE.confirm, text: "Temple: confirm" },
};

export function hrceTile(F) {
  const r = F?.hrce;
  if (!r) return { tone: "", text: "Temple land" };
  return HRCE[r.status] || { tone: TONE.clear, text: r.state === "AP" ? "Not temple-listed" : "Not HR&CE-listed" };
}

const ECOURTS_TXT = {
  not_searched: "Court cases (eCourts)",
  pending_case: "Pending case found",
  possible_match: "Court case: confirm",
  no_match: "No matching case",
};

/** eCourts party-name searches: no tone until searched, then the verdict's tone */
export function ecourtsTile(F) {
  const st = ecourtsStatus(F?.ecourts);
  return { tone: st === "not_searched" ? "" : VERDICT_CLASS[st], text: ECOURTS_TXT[st] };
}
