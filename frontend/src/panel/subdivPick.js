// The sub-division the records (Patta, FMB, A-Register, EC, guideline value) are fetched for, when it differs
// from the 2023-24 map snapshot: picked from the list eservices gives today, or typed in by the person.
import { sourceLine } from "../components/surveyNotice.js";
import { sameSub } from "../lib/subdiv.js";

/** " /2b " -> "2B" */
export const normaliseSub = (v) =>
  String(v || "")
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/^\/+|\/+$/g, "");

/** sub-division codes as the revenue records write them: 2, 2B, 1A2, 1/A */
export const isSub = (v) => /^[0-9A-Z]{1,6}(\/[0-9A-Z]{1,6}){0,2}$/.test(v);

export const ENTRY_HINT = "Enter a sub-division such as 2, 2B or 1A2.";

const LIVE_LINES = {
  loading: "Checking eservices for the current sub-divisions.",
  rate_limited: "eservices is limiting requests from this connection. Try again in 30 to 60 minutes, or enter the sub-division below.",
  fetcher_down: "The document service is not running, so eservices cannot be checked. Enter the sub-division below.",
  failed: "The eservices check failed. Enter the sub-division below.",
  no_codes: "The eservices codes for this village are not in the map data. Enter the sub-division below.",
};

/**
 * What to say under the picker. tone: "ok" | "confirm" | "" (plain).
 * live: null (not asked) or the answer of checkEservices().
 */
export function pickerNote(survey, used, live) {
  if (!live) return { text: "", tone: "" };
  if (live.state !== "ok") return { text: LIVE_LINES[live.state] ?? LIVE_LINES.failed, tone: "" };
  const listed = live.subdivisions || [];
  const src = sourceLine(live);
  if (!live.known) return { text: `Survey ${survey} is not listed on eservices. ${src}.`, tone: "confirm" };
  if (!listed.length) return { text: `eservices lists survey ${survey} with no sub-divisions. ${src}.`, tone: "" };
  if (!used) return { text: `Choose the sub-division on the Patta or sale deed. ${src}.`, tone: "" };
  return listed.some((c) => sameSub(c, used))
    ? { text: `${survey}/${used} is listed on eservices today. ${src}.`, tone: "ok" }
    : { text: `${survey}/${used} is not listed on eservices today. Check the number on the Patta or FMB. ${src}.`, tone: "confirm" };
}
