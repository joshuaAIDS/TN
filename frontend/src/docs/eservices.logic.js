// Pure helpers for the Patta / FMB / A-Register / TSLR dialogs (no React, no DOM).

/** request body for /api/docs/<kind>/start-search . vals = {by, survey, sub, patta} (raw input values) */
export function eservicesBody(kind, p, vals, mob = "") {
  const rc = p.rev_codes || {};
  const common = {
    district: p.district,
    taluk: p.taluk,
    village: p.village,
    mobile_no: mob,
    district_code: rc.district || "",
    taluk_code: rc.taluk || "",
    village_code: rc.village || "",
  };
  const survey = String(vals.survey ?? "").trim();
  const sub = String(vals.sub ?? "").trim();
  const patta = String(vals.patta ?? "").trim();
  if (kind === "areg") return { ...common, survey_no: survey, sub_division: sub || "-" };
  if (kind === "fmb") return { ...common, survey_no: survey, subdiv_no: sub || "-" };
  const bySurvey = vals.by === "survey";
  return {
    ...common,
    search_by: vals.by,
    survey_no: bySurvey ? survey : "",
    sub_division: bySurvey ? sub : "",
    patta_no: vals.by === "patta" ? patta : "",
  };
}

/** body of /api/docs/tslr/start-search */
export function tslrBody(p, v) {
  const rc = p.rev_codes || {};
  return {
    district: p.district,
    taluk: p.taluk,
    district_code: rc.district || "",
    taluk_code: rc.taluk || "",
    town: String(v.town ?? "").trim(),
    ward_no: String(v.ward ?? "").trim(),
    block_no: String(v.block ?? "").trim(),
    survey_no: String(v.survey ?? "").trim(),
    subdiv_no: String(v.sub ?? "").trim(),
  };
}

/** "Survey 374 has sub-divisions on eservices: 1, 2, 3. Enter one…" -> ["1","2","3"] ([] when the message is another error) */
export function parseSubdivs(msg) {
  const m = String(msg).match(/sub-divisions on eservices:\s*([^.]+)\.|Listed:\s*([^.]+)/i);
  if (!m) return [];
  return (m[1] || m[2])
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 40);
}

export const isMobile = (s) => /^\d{10}$/.test(String(s).trim());
export const isOtp = (s) => /^\d{4,8}$/.test(String(s).trim());
/** "98••••••21" */
export const maskMobile = (mob) => `${mob.slice(0, 2)}••••••${mob.slice(-2)}`;

/** the fields the Patta / TSLR record keeps: the form fields plus the summary fields */
const mergedFields = (r) => ({ ...(r.fields || {}), ...(r.summary?.fields || {}) });

/** {pdf_url} of the portal PDF kept for this session, so the report can offer it for download ({} when none) */
const pdfLink = (kind, r, sid) =>
  r.pdf_available && sid ? { pdf_url: `/api/docs/${kind}/download/${encodeURIComponent(sid)}` } : {};

// What gets saved to the plot's facts (the report reads this shape).
export const aregFact = (r, when, sid) => ({ when, land: r.land || {}, fields: r.fields || {}, ...pdfLink("areg", r, sid) });
export const fmbFact = (r, when) => ({ when, pdf_url: r.pdf_url });
export const pattaFact = (r, when, sid) => ({
  when,
  source: "eservices",
  fields: mergedFields(r),
  rows: r.rows || [],
  surveys: r.summary?.surveys || [],
  ...pdfLink("patta", r, sid),
});

/**
 * TSLR success -> facts patch. In towns the TSLR is the title record, so it fills the Patta slot of the report
 * (unless a Patta is already there) and the A-Register slot (unless one is already there).
 */
export function tslrFacts(r, F, when) {
  const patch = {};
  if (!F.patta)
    patch.patta = {
      source: "tslr",
      when,
      fields: mergedFields(r),
      rows: r.rows || [],
      surveys: r.summary?.surveys || [],
    };
  patch.tslr = { when, picked: r.picked || {}, land: r.land || {} };
  if (!F.areg) patch.areg = { source: "tslr", when, land: r.land || {}, fields: {} };
  return patch;
}

const RESTRICTED_FLAGS = ["temple", "water_body", "poramboke", "government", "burial", "road"];
/** the labels of a "restricted" A-Register verdict (only the flags that make land unsellable) */
export const restrictedLabels = (L) =>
  (L.labels || []).filter((_, i) => RESTRICTED_FLAGS.includes((L.flags || [])[i]));

/** "temple: a, b · road: c" ("Words found") */
export const wordsText = (L) =>
  Object.entries(L.words || {})
    .map(([k, v]) => `${k}: ${[].concat(v).join(", ")}`)
    .join(" · ");
