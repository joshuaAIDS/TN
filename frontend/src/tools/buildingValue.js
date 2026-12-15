// Building value for registration: plinth area x construction rate, less depreciation for age (pure, no React).
//
// The official PWD plinth-area rates (per sq m, by type of construction, revised from 16.08.2025) and the
// depreciation table are applied by the Registration Department; reliable copies of them were not found online
// (Nov 2026; sources disagree). So the rate and the yearly depreciation are entered by the person, from the
// TNREGINET building value calculator or the Sub-Registrar, and this tool shows the arithmetic.

import { AREA_UNITS, convert } from "./units.js";

/**
 * @param {{area:number, areaUnit:string, rate:number, rateUnit:string, age:number, deprPerYear:number, maxDepr:number}} p
 *   rate is rupees per rateUnit (sqft or sqm); deprPerYear and maxDepr are percentages
 */
export function buildingValue({ area, areaUnit = "sqft", rate, rateUnit = "sqft", age = 0, deprPerYear = 0, maxDepr = 100 }) {
  const areaInRateUnit = convert(area || 0, areaUnit, rateUnit, AREA_UNITS);
  const newCost = areaInRateUnit * (rate || 0);
  const deprPct = Math.min(Math.max(0, (age || 0) * (deprPerYear || 0)), Math.max(0, Math.min(100, maxDepr)));
  const depreciation = (newCost * deprPct) / 100;
  return { areaInRateUnit, newCost, deprPct, depreciation, value: newCost - depreciation };
}
