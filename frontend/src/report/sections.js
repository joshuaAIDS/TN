// The report's sections for "Download separately" (menu order: records, then site checks; the guideline value is
// a record here though it closes the page), and the original portal PDFs kept in the facts.

export const SECTIONS = [
  { id: "property", label: "Property and boundaries", group: "records" },
  { id: "owner", label: "Ownership match", group: "records" },
  { id: "patta", label: "Patta and chitta", group: "records" },
  { id: "areg", label: "Land classification (A-Register)", group: "records" },
  { id: "fmb", label: "FMB sketch", group: "records" },
  { id: "ec", label: "Encumbrance certificate", group: "records" },
  { id: "waqf", label: "Waqf Board lands", group: "records" },
  { id: "hrce", label: "HR&CE temple lands", group: "records" },
  { id: "ecourts", label: "Court cases", group: "records" },
  { id: "guideline", label: "Guideline value", group: "records" },
  { id: "shape", label: "Plot shape and facing", group: "site" },
  { id: "road", label: "Road access", group: "site" },
  { id: "water", label: "Water bodies", group: "site" },
  { id: "burial", label: "Burial grounds", group: "site" },
  { id: "power", label: "Power lines", group: "site" },
  { id: "location", label: "Location hazards", group: "site" },
  { id: "nuisance", label: "Nuisances nearby", group: "site" },
  { id: "tasmac", label: "TASMAC shops", group: "site" },
  { id: "groundwater", label: "Groundwater", group: "site" },
  { id: "soil", label: "Soil type", group: "site" },
  { id: "nearby", label: "Nearby places", group: "site" },
  { id: "facilities", label: "Facilities", group: "site" },
];

/** CSS that, in print only, leaves the title block, one section and the disclaimer */
export const soloCss = (id) => `@media print{
#landReport .paper > :not(.hero):not(.disc):not([data-sec="${id}"]){display:none !important}
#landReport .paper .hero{grid-template-columns:1fr !important}
#landReport .paper .hero > :not(.hl){display:none !important}
}`;

/** The PDFs fetched from the portals, as {id, label, url}; only those this plot has. */
export function originalDocs(f) {
  return [
    { id: "patta", label: "Patta / Chitta (PDF)", url: f.patta?.pdf_url || f.patta?.view_url },
    { id: "areg", label: "A-Register extract (PDF)", url: f.areg?.pdf_url },
    { id: "fmb", label: "FMB sketch (PDF)", url: f.fmb?.pdf_url },
    { id: "ec", label: "Encumbrance certificate (PDF)", url: f.ec?.download_url },
  ].filter((d) => typeof d.url === "string" && d.url);
}
