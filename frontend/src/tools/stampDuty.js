// Stamp duty and registration fee on a sale deed in Tamil Nadu (pure, no React).
//
// Default rates checked in Nov 2026 against the TNREGINET calculator and several secondary sources: a sale deed (conveyance)
// pays 7% stamp duty and a 2% registration fee (reduced from 4% in April 2023; some websites still show 4%), on
// the higher of the price in the deed and the guideline value of the property (land, plus any building).
// Concessions (for example for women buyers, or settlement and gift deeds within a family) differ between sources,
// so they are not calculated here: the person is told to confirm them with the Sub-Registrar.

import DEFAULTS from "./data/saleDeed.json";

/** Fallback rates (data/saleDeed.json). The live ones come from the fetcher: see saleDeedRates.js. */
export const SALE_DEED = {
  stampDutyPct: DEFAULTS.stampDutyPct,
  registrationFeePct: DEFAULTS.registrationFeePct,
  checked: DEFAULTS.checked,
  source: DEFAULTS.source,
};

/**
 * @param {{price:number, landGuideline:number, buildingValue?:number}} p  amounts in rupees
 * @returns {{guidelineTotal, base, basedOn, stampDuty, registrationFee, total, pctOfPrice}}
 */
export function saleDeedCharges({ price, landGuideline, buildingValue = 0 }, rates = SALE_DEED) {
  const guidelineTotal = (landGuideline || 0) + (buildingValue || 0);
  const base = Math.max(price || 0, guidelineTotal);
  const basedOn = base === 0 ? "none" : (price || 0) >= guidelineTotal ? "price" : "guideline";
  const stampDuty = Math.round((base * rates.stampDutyPct) / 100);
  const registrationFee = Math.round((base * rates.registrationFeePct) / 100);
  const total = stampDuty + registrationFee;
  return {
    guidelineTotal,
    base,
    basedOn,
    stampDuty,
    registrationFee,
    total,
    pctOfPrice: price ? (100 * total) / price : null,
  };
}

/** land guideline value from a rate per unit and the plot's area in that unit */
export const landGuidelineValue = (ratePerUnit, area) => (ratePerUnit || 0) * (area || 0);
