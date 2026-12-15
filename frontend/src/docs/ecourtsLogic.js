// Pure helpers for the eCourts party-name search (no React, no DOM).
//
// facts.ecourts = { fetchedAt, source, source_url, searches: [search, ...] } (newest first), where each search
// is the fetcher's /api/ecourts/search `search` object (see backend services/ecourts_service/flow.py).
import { TONE } from "../lib/status.js";

export const MAX_SEARCHES = 20;
const MAX_PARTIES = 12;
const LOAN_KINDS = new Set(["loan", "loan closed"]);
const NAME_HEAD = /owner|name|பெயர்/i;
const FATHER_HEAD = /father|husband|relation|தந்தை|கணவர்|உறவு/i;

/** "A; B\nC" -> ["A", "B", "C"] */
const names = (s) =>
  String(s || "")
    .split(/[;\n]/)
    .map((x) => x.trim())
    .filter((x) => x.length > 1);

/** owner + father pairs from a Patta table whose header has a name column and a father / husband column */
function pattaRowsParties(rows) {
  const at = (rows || []).findIndex((r) => r.some((c) => FATHER_HEAD.test(c)) && r.some((c) => NAME_HEAD.test(c)));
  if (at < 0) return [];
  const head = rows[at];
  const fi = head.findIndex((c) => FATHER_HEAD.test(c));
  const ni = head.findIndex((c, i) => i !== fi && NAME_HEAD.test(c));
  if (ni < 0) return [];
  const out = [];
  for (const r of rows.slice(at + 1)) {
    if (r.length !== head.length) break;
    const name = String(r[ni] || "")
      .replace(/^\s*\d+\s*[.)]?\s*/, "")
      .trim();
    if (name && !/^[\d\s./-]+$/.test(name))
      out.push({
        name,
        father: String(r[fi] || "").trim(),
        source: "Patta owner",
      });
  }
  return out;
}

/**
 * The people to search for: Patta owners (with the father's name when the Patta table has it), then the
 * executants and claimants of the EC's transfer entries. Loan claimants are lenders, so they are left out.
 */
export function partyCandidates(F) {
  const patta = F?.patta || {};
  const fromRows = pattaRowsParties(patta.rows);
  const owners = fromRows.length
    ? fromRows
    : names(patta.fields?.["Owner(s)"]).map((name) => ({
        name,
        father: "",
        source: "Patta owner",
      }));
  const ec = (F?.loans?.entries || [])
    .filter((e) => !LOAN_KINDS.has(e.kind))
    .flatMap((e) => [
      ...names(e.executant).map((name) => ({
        name,
        father: "",
        source: `EC executant, doc ${e.doc_no}`,
      })),
      ...names(e.claimant).map((name) => ({
        name,
        father: "",
        source: `EC claimant, doc ${e.doc_no}`,
      })),
    ]);
  const seen = new Set();
  return [...owners, ...ec]
    .filter((p) => {
      const k = p.name.toLowerCase();
      return !seen.has(k) && seen.add(k);
    })
    .slice(0, MAX_PARTIES);
}

const searchKey = (s) => [s.complex_value, String(s.party_name).toLowerCase(), s.year, s.case_status].join("|");

/** facts.ecourts after one more search: the same search run again replaces the older one */
export function ecourtsFact(prev, search) {
  const key = searchKey(search);
  const searches = [search, ...(prev?.searches || []).filter((s) => searchKey(s) !== key)].slice(0, MAX_SEARCHES);
  return {
    fetchedAt: search.fetched_at,
    source: search.source,
    source_url: search.source_url,
    searches,
  };
}

/** "not_searched" | "pending_case" | "possible_match" | "no_match" over every search run for the plot */
export function ecourtsStatus(fact) {
  const verdicts = new Set((fact?.searches || []).map((s) => s.verdict));
  if (!verdicts.size) return "not_searched";
  if (verdicts.has("pending_case")) return "pending_case";
  if (verdicts.has("possible_match")) return "possible_match";
  return "no_match";
}

export const VERDICT_TEXT = {
  not_searched: "Not checked",
  pending_case: "Pending case naming a party of this land",
  possible_match: "Possible match: confirm with the case papers",
  no_match: "No matching case in the searches run",
};

/** status tone (lib/status.js) shared by the tile and the result box */
export const VERDICT_CLASS = {
  not_searched: TONE.none,
  pending_case: TONE.adverse,
  possible_match: TONE.confirm,
  no_match: TONE.clear,
};

export const LEVEL_TEXT = {
  high: "Likely the same person",
  medium: "Same name",
  low: "Possible namesake",
  none: "Different name",
};

/** "Combined Courts, Thirumayam · Ramasamy · 2019 · Pending" */
export const searchLabel = (s) => [s.complex, s.party_name, s.year, s.case_status].join(" · ");

/** body of /api/docs/ecourts/start */
export const startBody = (p, parties, state = "") => ({
  district: p.district,
  taluk: p.taluk || "",
  ...(state ? { state } : {}),
  parties,
});
