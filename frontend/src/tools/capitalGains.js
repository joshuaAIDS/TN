// Capital gains on selling land or a building in India (pure, no React). An estimate, not tax advice.
//
// Rules (values in data/taxRules.json, checked Nov 2026; Income-tax Act 2025, Budget 2026 made no change for property):
//  - Held more than 24 months: long term. Otherwise short term, added to income and taxed at the slab rate.
//  - Long term: 12.5% without indexation.
//  - Bought before 23 July 2024 and sold by a resident individual or HUF: the seller may instead pay 20% with
//    indexation, whichever is lower. Indexation uses the Cost Inflation Index (CII) of the year of sale and of the
//    year of purchase (FY 2001-02 = 100; property bought earlier uses its fair market value on 1 April 2001).
//  - If the guideline value on the sale date is more than 110% of the price in the deed, the guideline value is
//    taken as the sale price.
//  - 4% health and education cess is added. Surcharge (high incomes) and exemptions (reinvesting in a house or in
//    bonds) are not applied; the result says so.

import RULES from "./data/taxRules.json";

/** The rules file: tools/data/taxRules.json (update it every April and after each Budget). */
export const TAX_RULES = RULES;
/** CBDT Cost Inflation Index by financial year (start year -> index). */
export const CII = Object.fromEntries(Object.entries(RULES.cii).map(([fy, v]) => [Number(fy), v]));
export const LATEST_CII_FY = RULES.latestCiiFy;
export const LTCG_RATE = RULES.ltcgRatePct;
export const LTCG_INDEXED_RATE = RULES.ltcgIndexedRatePct;
export const CESS_PCT = RULES.cessPct;
export const GRANDFATHER_DATE = RULES.grandfatherDate; // bought before this date: the 20%-with-indexation choice
export const BASE_DATE = RULES.baseDate;
export const LONG_TERM_MONTHS = RULES.longTermMonths;
export const GUIDELINE_TOLERANCE = RULES.guidelineTolerance;

const d = (s) => new Date(`${s}T00:00:00Z`);

/** "2024-05-10" -> 2024 (FY 2024-25); "2024-02-01" -> 2023 */
export function fyStart(dateStr) {
  const x = d(dateStr);
  return x.getUTCMonth() >= 3 ? x.getUTCFullYear() : x.getUTCFullYear() - 1;
}

export const fyLabel = (start) => `${start}-${String((start + 1) % 100).padStart(2, "0")}`;

const isoDay = (t) => t.toISOString().slice(0, 10);

/** true once today's financial year is past the newest Cost Inflation Index in the rules file */
export const rulesOutOfDate = (today = new Date()) => fyStart(isoDay(today)) > LATEST_CII_FY;

/** true when held more than 24 months (sold after the same day 24 months later) */
export function isLongTerm(bought, sold) {
  const b = d(bought);
  const limit = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + LONG_TERM_MONTHS, b.getUTCDate()));
  return d(sold) > limit;
}

const cii = (fy) => CII[Math.max(fy, 2001)];

/**
 * @param {object} p
 *   bought, sold: "YYYY-MM-DD"; cost: purchase cost (or fair market value on 1 April 2001 if bought earlier);
 *   price: sale price in the deed; guidelineAtSale: guideline value on the sale date (optional);
 *   expenses: brokerage etc. on the sale; improvements: [{date, cost}]; residentIndividual: true for a resident
 *   individual or HUF
 * @returns {{error?, kind, saleValue, usedGuideline, ...}}
 */
export function capitalGains(p) {
  const { bought, sold, cost = 0, price = 0, guidelineAtSale = 0, expenses = 0, improvements = [] } = p;
  const residentIndividual = p.residentIndividual !== false;
  if (!bought || !sold) return { error: "Enter the purchase and sale dates." };
  if (d(sold) <= d(bought)) return { error: "The sale date must be after the purchase date." };

  const usedGuideline = guidelineAtSale > price * GUIDELINE_TOLERANCE;
  const saleValue = usedGuideline ? guidelineAtSale : price;
  // improvements made before 1 April 2001 are not counted when the base is the 2001 value
  const imps = improvements.filter((x) => x && x.cost > 0 && x.date && x.date >= BASE_DATE && x.date <= sold);
  const impCost = imps.reduce((s, x) => s + x.cost, 0);
  const plainGain = saleValue - expenses - cost - impCost;
  const out = { kind: isLongTerm(bought, sold) ? "long" : "short", saleValue, usedGuideline, plainGain, impCost };

  if (out.kind === "short") return { ...out, note: "Short-term gain: added to your income and taxed at your slab rate." };

  const plainTax = Math.max(0, plainGain) * (LTCG_RATE / 100);
  out.plain = { rate: LTCG_RATE, gain: plainGain, tax: plainTax, cess: plainTax * (CESS_PCT / 100) };
  out.plain.total = out.plain.tax + out.plain.cess;

  const grandfathered = bought < GRANDFATHER_DATE && residentIndividual;
  const sellFy = fyStart(sold);
  if (grandfathered && sellFy > LATEST_CII_FY) {
    out.indexedNote = `The Cost Inflation Index for FY ${fyLabel(sellFy)} is not notified yet, so the 20%-with-indexation choice cannot be worked out.`;
  } else if (grandfathered) {
    const buyFy = Math.max(fyStart(bought), 2001);
    const indexedCost = (cost * cii(sellFy)) / cii(buyFy);
    const indexedImp = imps.reduce((s, x) => s + (x.cost * cii(sellFy)) / cii(fyStart(x.date)), 0);
    const gain = saleValue - expenses - indexedCost - indexedImp;
    const tax = Math.max(0, gain) * (LTCG_INDEXED_RATE / 100);
    out.indexed = {
      rate: LTCG_INDEXED_RATE,
      ciiBuy: cii(buyFy),
      ciiSell: cii(sellFy),
      buyFy,
      sellFy,
      indexedCost,
      indexedImp,
      gain,
      tax,
      cess: tax * (CESS_PCT / 100),
    };
    out.indexed.total = out.indexed.tax + out.indexed.cess;
  }
  out.best = out.indexed && out.indexed.total < out.plain.total ? "indexed" : "plain";
  out.note =
    "Estimate only: surcharge for high incomes and exemptions (buying another house, or capital-gains bonds) are not applied. Confirm with a tax adviser.";
  return out;
}
