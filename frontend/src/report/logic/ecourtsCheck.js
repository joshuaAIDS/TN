// Court cases from the eCourts party-name searches. One search covers one name, one court complex and one
// registration year, so a clear result states exactly what was searched.
import { CLEAR, ADVERSE, CONFIRM, NOT_CHECKED, CRITICAL, MODERATE, MINOR } from "./checkStatus.js";
import { ecourtsStatus } from "../../docs/ecourtsLogic.js";
import { nOf } from "./plural.js";

const caseRef = (c) =>
  [c.case_type, c.case_no && c.case_year ? `${c.case_no}/${c.case_year}` : c.case_no].filter(Boolean).join(" ") || c.case || "";
const pendingCase = (c) => ["Pending case", caseRef(c), "in", c.court].filter(Boolean).join(" ");
const coverage = (s) => `${s.party_name} in ${s.complex}, ${s.year}`;

export const ecourts = {
  id: "ecourts",
  label: "Court cases (eCourts)",
  record: "ecourts",
  source: (p, f) => f.ecourts?.source || "eCourts party-name search (services.ecourts.gov.in)",
  deny: /\bno (court |pending )?(cases?|litigation|suits?|disputes?)\b|\bfree (of|from) (litigation|disputes?)\b/i,
  resolve(p, f) {
    const searches = f.ecourts?.searches || [];
    const status = ecourtsStatus(f.ecourts);
    const cases = searches.flatMap((s) => s.cases || []);
    const data = { searches: searches.length };
    if (status === "not_searched")
      return {
        status: NOT_CHECKED,
        finding: "Court cases not searched on eCourts",
        badge: "Not checked",
        action: "Search eCourts for each owner in the patta and the EC chain, in the district courts and the High Court.",
        data,
      };
    if (status === "pending_case") {
      const pending = cases.filter((c) => c.status === "Pending" && c.match?.level !== "none" && c.match?.level !== "low");
      const strong = pending.find((c) => c.match.level === "high");
      const c = strong || pending[0] || { court: "an eCourts complex", match: {} };
      return {
        status: ADVERSE,
        severity: strong ? CRITICAL : MODERATE,
        floor: strong ? "HIGH" : "MEDIUM",
        finding: `${pendingCase(c)} names ${c.match.party || "a party of this land"}`,
        factFinding: `${pendingCase(c)} names a party of this land (${strong ? "likely the same person" : "same name"})`,
        badge: "Pending case",
        action: `Get the case papers${c.cnr ? ` (CNR ${c.cnr})` : ""} and an advocate's opinion before paying: a pending suit can bind a buyer.`,
        data,
      };
    }
    if (status === "possible_match") {
      const n = cases.filter((c) => c.match?.level && c.match.level !== "none").length;
      return {
        status: CONFIRM,
        severity: MODERATE,
        finding: `${nOf(n, "case")} with a possible namesake in ${nOf(searches.length, "search", "searches")}`,
        badge: "Possible match",
        action: "Compare the father's name and address in the case papers with the seller's, or ask your advocate to.",
        data,
      };
    }
    const covered = searches.map(coverage).join("; ");
    const factCovered = searches.map((s) => `${s.complex}, ${s.year}`).join("; ");
    if (searches.some((s) => s.truncated))
      return {
        status: CONFIRM,
        severity: MINOR,
        finding: `No matching case in the results shown for ${covered}, but the result list was cut off`,
        factFinding: `No matching case in the results shown (${factCovered}), but the result list was cut off`,
        badge: "Partial",
        action: "Search again with a fuller name or a single year so every result is shown.",
        data,
      };
    return {
      status: CLEAR,
      finding: `No case found for ${covered}`,
      factFinding: `No case found in ${nOf(searches.length, "search", "searches")}: ${factCovered}. Other names, courts and years were not searched.`,
      badge: `No match (${nOf(searches.length, "search", "searches")})`,
      data,
    };
  },
};
