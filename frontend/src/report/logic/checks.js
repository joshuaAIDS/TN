// The check registry. Each check resolves once per report to
//   { id, label, status, severity, finding, factFinding, badge, source, record, checkedAt, action, floor, key, deny, data }
// and every section (score, hard stops, verdict, red flags, coverage, card badges, summary facts) reads only these.
// registerCheck() takes the definition shape documented in checkDefs.js. A NOT_COVERED item whose `coveredBy` names
// a check leaves the "Not covered by this report" list once that check has been done for the plot.
import { ADVERSE, NOT_CHECKED, SEVERITIES } from "./checkStatus.js";
import { BUILTIN_CHECKS } from "./checkDefs.js";

/** Each record's name and fetch time (the facts' `when`; for map layers, when the report was made). */
const RECORDS = {
  ec: { name: "Encumbrance certificate", at: (p, f) => f.ec?.when },
  patta: { name: "Patta", at: (p, f) => f.patta?.when },
  areg: { name: "A-Register", at: (p, f) => f.areg?.when },
  fmb: { name: "FMB sketch", at: (p, f) => f.fmb?.when },
  waqf: { name: "Waqf Board lands list", at: (p, f) => f.waqf?.when },
  hrce: { name: "HR&CE temple land register", at: (p, f) => f.hrce?.when },
  guideline: { name: "Guideline value", at: (p, f) => f.guideline?.when || f.tngis?.when },
  tngis: { name: "TNGIS GI Viewer", at: (p, f) => f.tngis?.when },
  ecourts: { name: "eCourts searches", at: (p, f) => f.ecourts?.fetchedAt },
  map: { name: "Map layers (TNGIS 2023–24 snapshot)", at: (p, f, now) => now.toISOString() },
  flood: { name: "Flood hazard map", at: (p) => p.flood?.fetched_at || p.flood?.dataset_date },
  osm: {
    name: "OpenStreetMap zones",
    at: (p, f, now) => ["railway", "aerodrome", "quarry", "defence"].map((k) => p[k]?.dataset_date).find(Boolean) || now.toISOString(),
  },
};

/** Matters the report does not cover. `coveredBy`: the id of the check that would cover it. */
const NOT_COVERED = [
  { coveredBy: "ecourts", label: "Court cases and litigation (eCourts, High Court)" },
  { coveredBy: "lis_pendens", label: "Lis pendens: pending suits noted at the Sub-Registrar office" },
  { coveredBy: "cersai", label: "Bank charges registered with CERSAI" },
  { coveredBy: "deeds", label: "Contents of the title deeds (only the EC index was read)" },
  { coveredBy: "approvals", label: "Layout and building approvals (DTCP, CMDA, local body)" },
  { coveredBy: "zoning", label: "Zoning and master-plan land use" },
  { coveredBy: "flood_zone", label: "Flood-prone areas" },
  { coveredBy: "railway", label: "Railway land and railway proximity" },
  { coveredBy: "crz", label: "Coastal Regulation Zone (CRZ)" },
  { coveredBy: "hrce", label: "HR&CE temple land register" },
  { coveredBy: "s47a", label: "Section 47-A stamp duty (undervaluation) proceedings" },
  { coveredBy: "land_ceiling", label: "Land ceiling and revenue court proceedings" },
  { coveredBy: "property_tax", label: "Property tax and electricity dues" },
  { coveredBy: "possession", label: "Physical possession, encroachment and boundary stones on site" },
];

const REGISTRY = [];
const BY_ID = new Map();

export function registerCheck(def) {
  if (!def?.id || typeof def.resolve !== "function") throw new Error("registerCheck: id and resolve() are required");
  if (BY_ID.has(def.id)) throw new Error(`registerCheck: duplicate check id "${def.id}"`);
  if (def.record && !RECORDS[def.record]) throw new Error(`registerCheck: unknown record "${def.record}"`);
  REGISTRY.push(def);
  BY_ID.set(def.id, def);
}
BUILTIN_CHECKS.forEach(registerCheck);

/** Items of NOT_COVERED that no check of this report covers (a registered check that was not done covers nothing). */
export function notCovered(checks) {
  const done = new Set(checks.filter((c) => c.status !== NOT_CHECKED).map((c) => c.id));
  return NOT_COVERED.filter((n) => !done.has(n.coveredBy));
}

const asIso = (t) => (t == null ? null : typeof t === "number" ? new Date(t).toISOString() : t);

function resolveOne(def, p, f, now) {
  const r = def.resolve(p, f);
  const source = r.source || (typeof def.source === "function" ? def.source(p, f) : def.source) || "";
  const done = r.status !== NOT_CHECKED;
  return {
    id: def.id,
    label: def.label,
    status: r.status,
    severity: done && r.severity ? r.severity : null,
    finding: r.finding,
    factFinding: r.factFinding || r.finding,
    badge: r.badge,
    source,
    record: def.record || null,
    checkedAt: done && def.record ? asIso(RECORDS[def.record].at(p, f, now) || f._saved) : null,
    action: r.action || "",
    floor: r.floor || null,
    key: !!def.key,
    deny: def.deny || null,
    data: r.data || {},
  };
}

/** Every registered check resolved for this plot, in report order. */
export function resolveChecks(p, f, now = new Date()) {
  return REGISTRY.map((d) => resolveOne(d, p, f || {}, now));
}

/** { id: record } view of resolveChecks(). */
export const byId = (checks) => Object.fromEntries(checks.map((c) => [c.id, c]));

/** Adverse and confirm findings, most serious first (critical, moderate, minor; adverse before confirm). */
export function redFlags(checks) {
  const rank = (c) => SEVERITIES.indexOf(c.severity) * 2 + (c.status === ADVERSE ? 0 : 1);
  return checks.filter((c) => c.severity).sort((a, b) => rank(a) - rank(b));
}

/** One entry per record actually used, with its fetch time (the data-freshness strip). */
export function freshness(checks) {
  const seen = new Map();
  for (const c of checks)
    if (c.record && c.status !== NOT_CHECKED && !seen.has(c.record))
      seen.set(c.record, { record: c.record, name: RECORDS[c.record].name, at: c.checkedAt });
  return [...seen.values()];
}
