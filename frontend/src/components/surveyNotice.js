// Wording and the live eservices check shown when the search found only a parent survey
// (the survey asked for is newer than the map snapshot).
import { SNAPSHOT_YEARS } from "../lib/dataSource.js";
import { fmtWhen } from "../lib/format.js";

const alnum = (s) => String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "");

/** "148/1A2" -> {base: "148", sub: "1A2"} */
export function splitSurvey(survey) {
  const [base, ...rest] = String(survey || "").split("/");
  return { base: base.trim(), sub: rest.join("/").trim() };
}

export const parentNotice = (p) =>
  `Survey ${p.requested} is not in the map data (TNGIS, ${SNAPSHOT_YEARS}). ` +
  `Showing parent survey ${p.shown}. Records are fetched for ${p.requested}; the FMB sketch gives its current boundary.`;

/**
 * Sub-divisions eservices lists today for the survey's base number, via the document fetcher.
 * Never throws: {state: "ok", known, subdivisions, source, fetched_at} | {state: "rate_limited" |
 * "fetcher_down" | "failed" | "no_codes"}
 */
export async function checkEservices(rev, requested, fetchImpl = fetch) {
  if (!rev?.district || !rev?.taluk || !rev?.village) return { state: "no_codes" };
  const q = new URLSearchParams({
    district: rev.district,
    taluk: rev.taluk,
    village: rev.village,
    survey: splitSurvey(requested).base,
  });
  try {
    const r = await fetchImpl(`/api/docs/patta/subdivisions?${q}`);
    if (r.status === 429) return { state: "rate_limited" };
    if (r.status === 503) return { state: "fetcher_down" }; // the map server could not reach the fetcher
    if (!r.ok) return { state: "failed" };
    return { state: "ok", ...(await r.json()) };
  } catch {
    return { state: "fetcher_down" };
  }
}

const LINES = {
  loading: "Checking eservices for the current sub-divisions.",
  rate_limited: "eservices is limiting requests from this connection. Try again in 30 to 60 minutes.",
  fetcher_down: "The live eservices check is unavailable because the document service is not running.",
  failed: "Live eservices check failed. Try again later.",
  no_codes: "",
};

/** the live line under the notice ("" = show none) */
export function liveLine(requested, live) {
  if (live.state !== "ok") return LINES[live.state] ?? "";
  const listed = live.subdivisions || [];
  if (!live.known || !listed.length) return "Not listed on eservices.";
  const line = `Listed on eservices today: ${listed.join(", ")}.`;
  const sub = alnum(splitSurvey(requested).sub);
  return !sub || listed.some((c) => alnum(c) === sub) ? line : `${requested} is not listed on eservices. ${line}`;
}

/** "eservices.tn.gov.in, View Patta (rural), checked 27 Nov 2026, 12:40 pm" */
export function sourceLine(live) {
  const at = live.fetched_at ? fmtWhen(live.fetched_at) : "";
  return `${live.source || "eservices.tn.gov.in"}${at ? `, checked ${at}` : ""}`;
}
