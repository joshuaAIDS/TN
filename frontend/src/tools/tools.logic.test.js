import { describe, it, expect } from "vitest";
import { AREA_UNITS, LENGTH_UNITS, convert, convertAll, convertPrice, totalPrice, fmtNum, parseAmount } from "./units.js";
import { SALE_DEED, saleDeedCharges, landGuidelineValue } from "./stampDuty.js";
import { CII, LATEST_CII_FY, TAX_RULES, capitalGains, fyStart, fyLabel, isLongTerm, rulesOutOfDate } from "./capitalGains.js";
import { ratesFrom } from "./saleDeedRates.js";
import { apartmentValue, udsShare } from "./apartment.js";
import { buildingValue } from "./buildingValue.js";
import { GLOSSARY, GROUPS, searchGlossary } from "./glossary.js";
import { sroRows } from "./sro.js";

const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

describe("units", () => {
  it("defines the Tamil Nadu land units exactly", () => {
    expect(convert(1, "acre", "cent")).toBe(100);
    expect(convert(1, "cent", "sqft")).toBeCloseTo(435.6, 10);
    expect(convert(1, "ground", "sqft")).toBe(2400);
    expect(close(convert(1, "ground", "cent"), 5.509641873)).toBe(true);
    expect(close(convert(1, "hectare", "acre"), 2.471053815)).toBe(true);
    expect(close(convert(1, "hectare", "are"), 100)).toBe(true);
    expect(close(convert(1, "sqm", "sqft"), 10.76391042)).toBe(true);
    expect(convert(1, "sqyd", "sqft")).toBe(9);
    expect(convert(1, "kuzhi", "sqft")).toBe(144);
  });
  it("lengths: survey chain and link, metric", () => {
    expect(convert(1, "chain", "link", LENGTH_UNITS)).toBeCloseTo(100, 10);
    expect(close(convert(1, "chain", "m", LENGTH_UNITS), 20.1168)).toBe(true);
    expect(close(convert(1, "m", "ft", LENGTH_UNITS), 3.280839895)).toBe(true);
    expect(close(convert(1, "mile", "km", LENGTH_UNITS), 1.609344)).toBe(true);
    expect(convert(1, "ft", "in", LENGTH_UNITS)).toBeCloseTo(12, 10);
  });
  it("round trips and convertAll", () => {
    for (const u of AREA_UNITS) expect(close(convert(convert(7.25, "cent", u.id), u.id, "cent"), 7.25)).toBe(true);
    const all = convertAll(1, "acre");
    expect(all).toHaveLength(AREA_UNITS.length);
    expect(all.find((r) => r.unit.id === "acre").value).toBe(1);
  });
  it("prices per unit and totals", () => {
    expect(convertPrice(4500, "sqft", "cent")).toBeCloseTo(1960200, 6);
    expect(convertPrice(1960200, "cent", "sqft")).toBeCloseTo(4500, 6);
    expect(convertPrice(100, "sqft", "ground")).toBe(240000);
    expect(totalPrice(4500, "sqft", 2, "cent")).toBeCloseTo(3920400, 6);
  });
  it("rejects an unknown unit", () => {
    expect(() => convert(1, "veli", "sqft")).toThrow(/Unknown unit/);
  });
  it("parses and formats amounts", () => {
    expect(parseAmount("45,00,000")).toBe(4500000);
    expect(parseAmount(" ₹ 1 200.5 ")).toBe(1200.5);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("-5")).toBeNull();
    expect(fmtNum(1234567.891)).toBe("12,34,567.89");
    expect(fmtNum(0.000123456)).toBe("0.000123");
    expect(fmtNum(NaN)).toBe("–");
  });
});

describe("stamp duty and registration fee (sale deed, Tamil Nadu)", () => {
  it("uses 7% + 2%", () => {
    expect([SALE_DEED.stampDutyPct, SALE_DEED.registrationFeePct]).toEqual([7, 2]);
  });
  it("charges on the guideline value when it is higher than the price", () => {
    const r = saleDeedCharges({ price: 4500000, landGuideline: 5000000, buildingValue: 500000 });
    expect(r).toMatchObject({ guidelineTotal: 5500000, base: 5500000, basedOn: "guideline", stampDuty: 385000, registrationFee: 110000, total: 495000 });
    expect(r.pctOfPrice).toBeCloseTo(11, 6);
  });
  it("charges on the price when it is higher", () => {
    expect(saleDeedCharges({ price: 6000000, landGuideline: 5000000 })).toMatchObject({ base: 6000000, basedOn: "price", stampDuty: 420000, registrationFee: 120000, total: 540000 });
  });
  it("handles empty input", () => {
    expect(saleDeedCharges({ price: 0, landGuideline: 0 })).toMatchObject({ base: 0, basedOn: "none", total: 0, pctOfPrice: null });
  });
  it("guideline value from a rate and an area", () => {
    expect(landGuidelineValue(3000, 2400)).toBe(7200000);
    expect(landGuidelineValue(null, 2400)).toBe(0);
  });
});

describe("capital gains", () => {
  it("financial years and the 24-month rule", () => {
    expect(fyStart("2024-03-31")).toBe(2023);
    expect(fyStart("2024-04-01")).toBe(2024);
    expect(fyLabel(2026)).toBe("2026-27");
    expect(isLongTerm("2025-01-01", "2026-12-31")).toBe(false);
    expect(isLongTerm("2025-01-01", "2027-01-01")).toBe(false); // exactly 24 months is not "more than"
    expect(isLongTerm("2025-01-01", "2027-01-02")).toBe(true);
  });
  it("has the notified index up to FY 2026-27", () => {
    expect(CII[2001]).toBe(100);
    expect([CII[2024], CII[2025], CII[2026]]).toEqual([363, 376, 384]);
    expect(LATEST_CII_FY).toBe(2026);
    const years = Object.keys(CII).map(Number);
    expect(years).toEqual(Array.from({ length: years.length }, (_, i) => 2001 + i));
    expect(Object.values(CII).every((v, i, a) => i === 0 || v > a[i - 1])).toBe(true);
  });
  it("bought in 2015: 12.5% without indexation is lower", () => {
    const r = capitalGains({ bought: "2015-06-01", sold: "2026-06-01", cost: 2000000, price: 8000000 });
    expect(r.kind).toBe("long");
    expect(r.plain).toMatchObject({ gain: 6000000, tax: 750000, cess: 30000, total: 780000 });
    expect(r.indexed.ciiBuy).toBe(254);
    expect(r.indexed.ciiSell).toBe(384);
    expect(r.indexed.indexedCost).toBeCloseTo((2000000 * 384) / 254, 4);
    expect(r.indexed.total).toBeCloseTo((8000000 - (2000000 * 384) / 254) * 0.2 * 1.04, 4);
    expect(r.best).toBe("plain");
  });
  it("bought in 2005: 20% with indexation is lower", () => {
    const r = capitalGains({ bought: "2005-05-01", sold: "2026-05-01", cost: 500000, price: 3000000 });
    expect(r.plain.total).toBeCloseTo(325000, 6);
    expect(r.indexed.total).toBeCloseTo((3000000 - (500000 * 384) / 117) * 0.2 * 1.04, 4);
    expect(r.best).toBe("indexed");
  });
  it("no indexation choice for property bought on or after 23 July 2024, or for others than resident individuals", () => {
    expect(capitalGains({ bought: "2024-07-23", sold: "2026-09-01", cost: 1, price: 2 }).indexed).toBeUndefined();
    expect(capitalGains({ bought: "2024-07-22", sold: "2026-09-01", cost: 1, price: 2 }).indexed).toBeDefined();
    expect(capitalGains({ bought: "2010-01-01", sold: "2026-09-01", cost: 1, price: 2, residentIndividual: false }).indexed).toBeUndefined();
  });
  it("short-term gains are not taxed here, only worked out", () => {
    const r = capitalGains({ bought: "2025-06-01", sold: "2026-06-01", cost: 1000000, price: 1500000, expenses: 20000 });
    expect(r).toMatchObject({ kind: "short", plainGain: 480000 });
    expect(r.plain).toBeUndefined();
    expect(r.note).toMatch(/slab rate/);
  });
  it("uses the guideline value only when it is more than 110% of the price", () => {
    expect(capitalGains({ bought: "2010-01-01", sold: "2026-06-01", cost: 0, price: 5000000, guidelineAtSale: 5600000 })).toMatchObject({ usedGuideline: true, saleValue: 5600000 });
    expect(capitalGains({ bought: "2010-01-01", sold: "2026-06-01", cost: 0, price: 5000000, guidelineAtSale: 5500000 })).toMatchObject({ usedGuideline: false, saleValue: 5000000 });
  });
  it("bought before 2001: the 1 April 2001 value is indexed from FY 2001-02; earlier improvements are left out", () => {
    const r = capitalGains({
      bought: "1995-01-01", sold: "2026-06-01", cost: 300000, price: 6000000,
      improvements: [{ date: "1998-01-01", cost: 999999 }, { date: "2010-07-01", cost: 100000 }],
    });
    expect(r.impCost).toBe(100000);
    expect(r.indexed.ciiBuy).toBe(100);
    expect(r.indexed.indexedImp).toBeCloseTo((100000 * 384) / 167, 6);
    expect(r.plain.gain).toBe(6000000 - 300000 - 100000);
  });
  it("a loss pays no tax", () => {
    const r = capitalGains({ bought: "2010-01-01", sold: "2026-06-01", cost: 9000000, price: 5000000 });
    expect(r.plain.total).toBe(0);
    expect(r.indexed.total).toBe(0);
  });
  it("says when the index for the sale year is not notified yet", () => {
    const r = capitalGains({ bought: "2010-01-01", sold: "2027-05-01", cost: 1, price: 2 });
    expect(r.indexed).toBeUndefined();
    expect(r.indexedNote).toMatch(/2027-28/);
  });
  it("checks the dates", () => {
    expect(capitalGains({ bought: "", sold: "2026-01-01" }).error).toMatch(/dates/);
    expect(capitalGains({ bought: "2026-01-02", sold: "2026-01-01" }).error).toMatch(/after/);
  });
});

describe("building value", () => {
  it("plinth area x rate, less depreciation, with the units converted", () => {
    const r = buildingValue({ area: 1200, areaUnit: "sqft", rate: 20000, rateUnit: "sqm", age: 10, deprPerYear: 1, maxDepr: 70 });
    expect(r.areaInRateUnit).toBeCloseTo(1200 * 0.09290304, 9);
    expect(r.newCost).toBeCloseTo(1200 * 0.09290304 * 20000, 6);
    expect(r.deprPct).toBe(10);
    expect(r.value).toBeCloseTo(r.newCost * 0.9, 6);
  });
  it("caps depreciation", () => {
    expect(buildingValue({ area: 100, rate: 1000, age: 80, deprPerYear: 2, maxDepr: 60 }).deprPct).toBe(60);
    expect(buildingValue({ area: 100, rate: 1000, age: 80, deprPerYear: 2, maxDepr: 500 }).deprPct).toBe(100);
    expect(buildingValue({ area: 100, rate: 1000 }).value).toBe(100000);
  });
});

describe("glossary", () => {
  it("every entry is complete and its 'see also' words exist", () => {
    const terms = new Set(GLOSSARY.map((g) => g.term));
    expect(terms.size).toBe(GLOSSARY.length);
    for (const g of GLOSSARY) {
      expect(g.term && g.meaning && GROUPS.includes(g.group)).toBeTruthy();
      for (const s of g.see) expect(terms.has(s)).toBe(true);
    }
  });
  it("searches English and Tamil, terms first", () => {
    expect(searchGlossary("patta")[0].term).toBe("Patta");
    expect(searchGlossary("பட்டா")[0].term).toBe("Patta");
    expect(searchGlossary("POramboke").map((g) => g.term)).toContain("Poramboke");
    expect(searchGlossary("water bodies").map((g) => g.term)).toContain("Poramboke"); // in the meaning
    expect(searchGlossary("zzzz")).toEqual([]);
    expect(searchGlossary("")).toHaveLength(GLOSSARY.length);
  });
  it("states the same sale-deed rates as the stamp duty tool", () => {
    expect(GLOSSARY.find((g) => g.term === "Stamp duty").meaning).toContain(`${SALE_DEED.stampDutyPct}% stamp duty plus a ${SALE_DEED.registrationFeePct}% registration fee`);
  });
});

describe("find your SRO", () => {
  const m = (o) => ({ zone_code: "1", zone: "Chennai", district_code: "20001", district: "Chennai South", sro_code: "20061:1", sro: "Kunrathur", village_code: "289", village: "Mangadu", score: 1, in_hint_district: false, ...o });
  it("puts the hinted district first and marks the best row", () => {
    const rows = sroRows({ matches: [m({}), m({ district: "Thiruvalur", district_code: "50003", sro: "Poonamallee", sro_code: "20058:1", in_hint_district: true })] });
    expect(rows.map((r) => r.sro)).toEqual(["Poonamallee", "Kunrathur"]);
    expect(rows[0].best).toBe(true);
    expect(rows[1].best).toBeUndefined();
  });
  it("orders by score otherwise, removes duplicates and tidies SRO names", () => {
    const rows = sroRows({ matches: [m({ score: 0.8, sro: "Aathur_Dindugal", village_code: "1" }), m({ score: 0.95 }), m({ score: 0.95 })] });
    expect(rows.map((r) => r.sro)).toEqual(["Kunrathur", "Aathur Dindugal"]);
  });
  it("no matches", () => {
    expect(sroRows({ matches: [] })).toEqual([]);
    expect(sroRows(null)).toEqual([]);
  });
});

describe("rules files", () => {
  it("the rules file drives the calculator's numbers", () => {
    expect(TAX_RULES.cii[String(LATEST_CII_FY)]).toBe(CII[LATEST_CII_FY]);
    expect(TAX_RULES.ltcgRatePct).toBe(12.5);
  });
  it("rulesOutOfDate turns on in the first financial year without an index", () => {
    expect(rulesOutOfDate(new Date("2027-03-31T12:00:00Z"))).toBe(false);
    expect(rulesOutOfDate(new Date("2027-04-01T12:00:00Z"))).toBe(true);
  });
  it("ratesFrom accepts only sensible percentages", () => {
    expect(ratesFrom({ stamp_duty_pct: 7, reg_fee_pct: 2 })).toMatchObject({ stampDutyPct: 7, registrationFeePct: 2, live: true });
    expect(ratesFrom({ stamp_duty_pct: 7 })).toBeNull();
    expect(ratesFrom({ stamp_duty_pct: -1, reg_fee_pct: 2 })).toBeNull();
    expect(ratesFrom(null)).toBeNull();
  });
});

describe("flat value", () => {
  it("UDS splits the land in the ratio of the flat to all flats", () => {
    expect(udsShare(2400, 1000, 6000)).toBe(400);
    expect(udsShare(2400, 7000, 6000)).toBeNull();
    expect(udsShare(0, 1000, 6000)).toBeNull();
  });
  it("composite rate × area", () => {
    expect(apartmentValue({ method: "composite", compositeRate: 9000, area: 1100 })).toEqual({ landValue: null, buildingValue: null, value: 9900000 });
    expect(apartmentValue({ method: "composite", compositeRate: 9000 }).error).toMatch(/area/);
  });
  it("land share plus depreciated building", () => {
    const r = apartmentValue({ method: "uds", landRate: 5000, uds: 400, builtUp: 1000, buildingRate: 2000, age: 10, deprPerYear: 1 });
    expect(r).toMatchObject({ landValue: 2000000, buildingValue: 1800000, deprPct: 10, value: 3800000 });
    expect(apartmentValue({ method: "uds", landRate: 5000, uds: 400 }).value).toBe(2000000);
    expect(apartmentValue({ method: "uds", landRate: 5000 }).error).toMatch(/UDS/);
  });
});
