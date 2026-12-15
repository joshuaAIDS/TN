// Pure logic of the EC dialog: period maths, SRO match ranking, hierarchy auto-pick, the facts it saves and the
// loan table rows.
import { aiLabel, bestByName, sim } from "../lib/names.js";

/** how far back the default EC period starts (1 Jan of this year minus N) */
export const EC_YEARS_BACK = 30;

const s = (x) => String(x ?? "");

/** local-date "YYYY-MM-DD" */
export const isoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** default period: 1 Jan EC_YEARS_BACK years ago .. yesterday */
export function defaultPeriod(today = new Date()) {
  const from = new Date(today.getFullYear() - EC_YEARS_BACK, 0, 1);
  return { from: isoDate(from), to: isoDate(new Date(today.getTime() - 864e5)) };
}

/** "Set the last 13 years" (shorter search when TNREGINET has more than 200 entries) */
export function lastYearsFrom(years = 13, now = new Date()) {
  const d = new Date(now.getTime());
  d.setFullYear(d.getFullYear() - years);
  return isoDate(d);
}

/**
 * /ec/find-village matches -> {found, alts}. Only matches in the plot's district; best score first, and
 * the SRO whose code ends ":1" wins ties. `found` only when it is a (near) exact name match; up to 4 others
 * are offered as alternatives.
 */
export function rankMatches(matches) {
  const ms = (matches || [])
    .filter((m) => m.in_hint_district)
    .sort(
      (a, b) =>
        b.score - a.score || (b.sro_code.endsWith(":1") ? 1 : 0) - (a.sro_code.endsWith(":1") ? 1 : 0),
    );
  const found = ms.length && ms[0].score >= 0.95 ? ms[0] : null;
  return { found, alts: ms.filter((m) => m !== found).slice(0, 4) };
}

/** no exact SRO match: guess zone + district by the district name, SRO by the taluk name */
export function guessHierarchy(H, p) {
  let zone = null,
    dist = null;
  H.forEach((z) => {
    const d = bestByName(z.children, p.district);
    if (d && (!dist || sim(d.label, p.district) > sim(dist.label, p.district))) {
      zone = z;
      dist = d;
    }
  });
  return { zone, dist, sro: bestByName(dist?.children || [], p.taluk) };
}

/** resolve zone/district/SRO objects from fetcher codes (the village->SRO lookup) */
export function resolveCodes(H, m) {
  const z = H.find((o) => o.value === m.zone_code);
  const d = (z?.children || []).find((o) => o.value === m.district_code);
  const sr = (d?.children || []).find((o) => o.value === m.sro_code);
  return { z, d, s: sr };
}

/** the request body of /api/docs/ec/start-search */
export function startBody({ z, d, s: sro, v, from, to, survey, subdiv }) {
  return {
    search_mode: "survey",
    zone: z.label,
    district: d.label,
    sro: sro.label,
    village: v.label,
    zone_code: z.value,
    district_code: d.value,
    sro_code: sro.value,
    village_code: v.value,
    ec_start_date: from,
    ec_end_date: to,
    survey_no: s(survey).trim(),
    sub_division: s(subdiv).trim(),
  };
}

/** facts.ec of a finished search */
export function ecFact({ r, z, d, s: sro, v, from, to, survey, subdiv, now = new Date() }) {
  return {
    when: now.toISOString(),
    nil: !!r.nil,
    pdf: !!r.pdf,
    download_url: r.download_url || "",
    message: r.message || "",
    zone: z?.label || "",
    reg_district: d?.label || "",
    sro: sro?.label || "",
    reg_village: v?.label || "",
    from,
    to,
    survey: s(survey).trim(),
    subdiv: s(subdiv).trim(),
  };
}

/** facts.loans of a nil EC (nothing registered, so nothing to check) */
export const nilLoans = () => ({
  verdict: "No documents registered in the EC period.",
  open_loans: 0,
  loans: [],
  entries: [],
  method: "nil EC",
  unmatched_closers: [],
});

/** "EC_<village>_S<survey>.pdf" */
export const ecFileName = (villageText, survey) =>
  `EC_${(villageText || "village").replace(/\W+/g, "_")}_S${s(survey).replace(/\W+/g, "-")}.pdf`;

/** the loan check URL belonging to an EC download URL */
export const loansUrl = (downloadUrl) => downloadUrl.replace("/download/", "/loans/");

/** one row of the loan table */
export function loanRow(e) {
  return {
    docNo: s(e.doc_no),
    date: s(e.date),
    nature: s(e.nature),
    claimant: s(e.claimant),
    amount: e.amount ? "₹" + s(e.amount) : "",
    cls: s(e.status),
    status: e.status === "open" ? "OPEN" : e.status === "closed" ? closedText(e.closed_by) : "",
  };
}

const closedText = (by) => (by?.length ? "closed by " + by.join(", ") : "closed");

/** everything the loan box shows, from the /loans/ response */
export function loanView(r) {
  const open = r.open_loans || 0,
    loans = r.loans || [],
    all = r.entries || [];
  return {
    open,
    cls: open ? "bad" : "good",
    verdict: s(r.verdict),
    method: aiLabel(r.method),
    note: r.note ? s(r.note) : "",
    loans: loans.map(loanRow),
    unmatched: r.unmatched_closers?.length ? r.unmatched_closers.map(s).join(", ") : "",
    all: all.map((e) => ({ docNo: s(e.doc_no), date: s(e.date), nature: s(e.nature), kind: s(e.kind) })),
  };
}
