// Value of a flat for registration in Tamil Nadu (pure, no React).
//
// Two ways, both from published figures the person enters (tnreginet.gov.in has no public, no-login lookup of a
// building's composite value that this app can read; checked Nov 2026):
//  - composite: the composite (land + building) rate per sq ft notified for the street or building × the flat's area
//  - uds: the land guideline rate × the flat's undivided share of land (UDS), plus the building value of the flat
// Stamp duty and the registration fee are then charged on the higher of that value and the price (stampDuty.js).
import { buildingValue } from "./buildingValue.js";

/** undivided share of land: the plot's land area split in the ratio of the flat's area to all flats' area */
export function udsShare(landArea, flatArea, allFlatsArea) {
  if (!(landArea > 0) || !(flatArea > 0) || !(allFlatsArea > 0) || flatArea > allFlatsArea) return null;
  return (landArea * flatArea) / allFlatsArea;
}

/**
 * @param {object} p
 *   method "composite": compositeRate (₹ per sq ft), area (sq ft)
 *   method "uds": landRate (₹ per sq ft), uds (sq ft), builtUp (sq ft), buildingRate (₹ per sq ft), age, deprPerYear
 * @returns {{error?, landValue, buildingValue, value}}
 */
export function apartmentValue(p) {
  if (p.method === "composite") {
    if (!(p.compositeRate > 0) || !(p.area > 0)) return { error: "Enter the composite rate and the flat's area." };
    return { landValue: null, buildingValue: null, value: p.compositeRate * p.area };
  }
  if (!(p.landRate > 0) || !(p.uds > 0)) return { error: "Enter the land guideline rate and the UDS." };
  const landValue = p.landRate * p.uds;
  const b =
    p.builtUp > 0 && p.buildingRate > 0
      ? buildingValue({ area: p.builtUp, rate: p.buildingRate, age: p.age || 0, deprPerYear: p.deprPerYear || 0 })
      : null;
  return { landValue, buildingValue: b ? b.value : 0, deprPct: b ? b.deprPct : 0, value: landValue + (b ? b.value : 0) };
}
