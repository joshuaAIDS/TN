// Area and length units used for land in Tamil Nadu, and conversions between them (pure, no React).
//
// Sizes are in square feet (area) or feet (length). Exact where the unit is defined exactly:
//   acre 43,560 sq ft; cent = 1/100 acre = 435.6 sq ft; ground 2,400 sq ft (TN Urban Land Tax Act 1966, s.2(8-A));
//   metre = 1/0.3048 ft (international foot), so 1 sq m = 1/0.09290304 sq ft; Gunter's chain 66 ft = 100 links.
// Kuzhi varies by region (144 to 145.2 sq ft are both in use); 144 is used here and flagged. Veli and maa are left
// out: no reliable figure was found (Nov 2026). Official records (patta, A-Register) use hectares and ares.

const SQM = 1 / 0.09290304;

export const AREA_UNITS = [
  { id: "sqft", label: "Square feet", short: "sq ft", size: 1 },
  { id: "sqm", label: "Square metre", short: "sq m", size: SQM },
  { id: "sqyd", label: "Square yard (gajam)", short: "sq yd", size: 9 },
  { id: "cent", label: "Cent", short: "cent", size: 435.6 },
  { id: "ground", label: "Ground", short: "ground", size: 2400 },
  { id: "acre", label: "Acre", short: "acre", size: 43560 },
  { id: "are", label: "Are (used in patta / A-Register)", short: "are", size: 100 * SQM },
  { id: "hectare", label: "Hectare", short: "ha", size: 10000 * SQM },
  { id: "kuzhi", label: "Kuzhi (varies by area)", short: "kuzhi", size: 144, note: "Kuzhi is taken as 144 sq ft; some places use 145.2 sq ft. Confirm the local value." },
];

export const LENGTH_UNITS = [
  { id: "ft", label: "Feet", short: "ft", size: 1 },
  { id: "in", label: "Inch", short: "in", size: 1 / 12 },
  { id: "yd", label: "Yard", short: "yd", size: 3 },
  { id: "m", label: "Metre", short: "m", size: 1 / 0.3048 },
  { id: "cm", label: "Centimetre", short: "cm", size: 1 / 30.48 },
  { id: "km", label: "Kilometre", short: "km", size: 1000 / 0.3048 },
  { id: "link", label: "Link (Gunter's, survey)", short: "link", size: 0.66 },
  { id: "chain", label: "Chain (Gunter's, 100 links)", short: "chain", size: 66 },
  { id: "furlong", label: "Furlong", short: "furlong", size: 660 },
  { id: "mile", label: "Mile", short: "mile", size: 5280 },
];

const byId = (units, id) => {
  const u = units.find((x) => x.id === id);
  if (!u) throw new Error(`Unknown unit: ${id}`);
  return u;
};

/** value in unit `from` expressed in unit `to` */
export function convert(value, from, to, units = AREA_UNITS) {
  return (Number(value) * byId(units, from).size) / byId(units, to).size;
}

/** value in unit `from` expressed in every unit: [{unit, value}] */
export function convertAll(value, from, units = AREA_UNITS) {
  return units.map((u) => ({ unit: u, value: convert(value, from, u.id, units) }));
}

/** a price per unit `from` (e.g. per sq ft) as a price per unit `to` (e.g. per cent) */
export function convertPrice(pricePerFrom, from, to, units = AREA_UNITS) {
  return (Number(pricePerFrom) * byId(units, to).size) / byId(units, from).size;
}

/** price per unit `priceUnit` x an area in `areaUnit` = the total price */
export function totalPrice(pricePerUnit, priceUnit, area, areaUnit, units = AREA_UNITS) {
  return Number(pricePerUnit) * convert(area, areaUnit, priceUnit, units);
}

/** a readable number: up to `digits` decimals, Indian digit grouping, no trailing zeros */
export function fmtNum(x, digits = 4) {
  if (!Number.isFinite(x)) return "–";
  const ax = Math.abs(x);
  const d = ax >= 1000 ? Math.min(digits, 2) : ax >= 1 ? digits : Math.max(digits, 6);
  return x.toLocaleString("en-IN", { maximumFractionDigits: d });
}

/** a parsed non-negative number from a text box, or null when it is empty or not a number */
export function parseAmount(text) {
  const s = String(text ?? "").replace(/[,\s₹]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
