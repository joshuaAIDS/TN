// The small helpers: legacy parity where the behaviour is unchanged, direct checks for the shared formatters.
import * as L from "../logic.js";
import { LG } from "./testSupport.js";

describe("small helpers", () => {
  it("RESTRICTED / NEAR_ORDER / TRANSFER", () => {
    expect(L.RESTRICTED).toEqual(LG.RESTRICTED);
    expect(L.NEAR_ORDER).toEqual(LG.NEAR_ORDER);
    expect(L.TRANSFER.source).toBe(LG.TRANSFER.source);
    expect(L.TRANSFER.flags).toBe(LG.TRANSFER.flags);
  });
  it("restrictedLabels", () => {
    for (const A of [undefined, {}, { flags: ["temple", "private"], labels: ["T", "P"] }, { flags: ["road", "burial", "x"], labels: ["R", "B", "X"] }])
      expect(L.restrictedLabels(A)).toEqual(LG.restrictedLabels(A));
  });
  it("years", () => {
    const pairs = [["1994-01-01", "2024-06-30"], ["2024-01-01", "2023-01-01"], [null, "2024-01-01"], ["2014-01-01", "2024-01-01"], ["x", "y"]];
    for (const [a, b] of pairs) expect(L.years(a, b)).toBe(LG.years(a, b));
  });
  it("FAC_RANK", () => {
    for (const k of ["School", "Higher Secondary School", "College", "Medical College", "Universities", "Hospital", "Hospitals", "District Hospital", "Primary Health Centre", "Health Sub Centre", "Police Station", "College Hospital", " Hospital "])
      expect(L.FAC_RANK(k)).toBe(LG.FAC_RANK(k));
  });
  it("gvParse", () => {
    const txts = [
      "Rs. 1,250 per sq.ft. residential", "Rs.1,500/sq.ft", "₹ 16146 / sq.m", "Rs 2,00,000 per acre", "5000 per cent", "1200 per sq. feet", "300 per square metre",
      "75000 per hectare", "250 per are", "Rs 90 / sqft", "100 per sq.mt", "no rate here", "", null, undefined, "1.5 lakh per furlong",
    ];
    for (const t of txts) expect(L.gvParse(t)).toEqual(LG.gvParse(t));
  });
  it("nameKey / namesMatch", () => {
    const names = ["Thiru. Anbu S/o Raman", "Mrs. Lakshmi W/o Gopal", "M. Selvam", "  ", "", null, "முருகன் செல்வம்", "Smt Kala", "A B", "Daughter of Ravi Kumar"];
    for (const a of names) {
      expect(L.nameKey(a)).toBe(LG.nameKey(a));
      for (const b of names) expect(L.namesMatch(a, b)).toBe(LG.namesMatch(a, b));
    }
  });
});

describe("shared formatters", () => {
  it("dmy: one day format, calendar dates never shift with the time zone, other text is kept", () => {
    expect(L.dmy("2024-06-30")).toBe("30 Jun 2024");
    expect(L.dmy("1994-01-01")).toBe("1 Jan 1994");
    expect(L.dmy("30/06/2024")).toBe("30/06/2024");
    expect(L.dmy("")).toBe("");
    expect(L.dmy(null)).toBe("");
  });
  it("dateTime: shows the time only when one was recorded", () => {
    expect(L.dateTime("2026-02-20")).toBe("20 Feb 2026");
    expect(L.dateTime("2026-02-20T09:30:00")).toMatch(/^20 Feb 2026, 9:30 am$/i);
    expect(L.dateTime(new Date(2026, 2, 5, 15, 30))).toMatch(/^5 Mar 2026, 3:30 pm$/i);
    expect(L.dateTime(undefined)).toBe("time not recorded");
    expect(L.dateTime("garbage")).toBe("time not recorded");
  });
  it("distanceText: metres below a kilometre, one decimal above", () => {
    expect(L.distanceText(0)).toBe("0 m");
    expect(L.distanceText(849.6)).toBe("850 m");
    expect(L.distanceText(1000)).toBe("1 km");
    expect(L.distanceText(1250)).toBe("1.3 km");
    expect(L.distanceText(5000)).toBe("5 km");
  });
  it("surveyLabel / reportTitle / areaUnits", () => {
    expect(L.surveyLabel({ survey_no: "12", subdiv: "3" })).toBe("12/3");
    expect(L.surveyLabel({ survey_no: "12", subdiv: "" })).toBe("12");
    expect(L.reportTitle({ survey_no: "12", subdiv: "3", village: "Kovur" })).toBe("Survey 12/3, Kovur");
    const a = L.areaUnits({ area_sqm: 4046.86 });
    expect(a.acres).toBeCloseTo(1);
    expect(a.sqft).toBeCloseTo(43560.1, 0);
  });
});
