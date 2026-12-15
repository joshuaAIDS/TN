import { describe, expect, it } from "vitest";
import {
  EC_YEARS_BACK,
  defaultPeriod,
  ecFact,
  ecFileName,
  guessHierarchy,
  isoDate,
  lastYearsFrom,
  loanRow,
  loanView,
  loansUrl,
  nilLoans,
  rankMatches,
  resolveCodes,
  startBody,
} from "./ecLogic.js";

describe("period maths", () => {
  it("isoDate pads and uses local fields", () => {
    expect(isoDate(new Date(2024, 0, 5))).toBe("2024-01-05");
    expect(isoDate(new Date(2024, 11, 31))).toBe("2024-12-31");
  });
  it("default period: 1 Jan EC_YEARS_BACK ago .. yesterday", () => {
    expect(EC_YEARS_BACK).toBe(30);
    expect(defaultPeriod(new Date(2026, 5, 15))).toEqual({ from: "1996-01-01", to: "2026-06-14" });
    expect(defaultPeriod(new Date(2026, 0, 1)).to).toBe("2025-12-31");
  });
  it("last 13 years", () => {
    expect(lastYearsFrom(13, new Date(2026, 5, 15))).toBe("2013-06-15");
  });
});

describe("rankMatches", () => {
  const m = (village, score, sro_code, in_hint_district = true) => ({ village, score, sro_code, in_hint_district });
  it("drops other districts, picks an exact match, lists up to 4 others", () => {
    const r = rankMatches([
      m("A", 0.8, "x:2"),
      m("B", 1, "x:2"),
      m("C", 1, "x:1"),
      m("D", 0.5, "y:1", false),
      m("E", 0.7, "x:3"),
      m("F", 0.6, "x:3"),
      m("G", 0.5, "x:3"),
      m("H", 0.4, "x:3"),
    ]);
    expect(r.found.village).toBe("C"); // tie on score: SRO code ending ":1" first
    expect(r.alts.map((x) => x.village)).toEqual(["B", "A", "E", "F"]);
  });
  it("no match >= 0.95: nothing found, the best ones become alternatives", () => {
    const r = rankMatches([m("A", 0.9, "x:2"), m("B", 0.94, "x:2")]);
    expect(r.found).toBeNull();
    expect(r.alts.map((x) => x.village)).toEqual(["B", "A"]);
  });
  it("empty / missing", () => {
    expect(rankMatches(undefined)).toEqual({ found: null, alts: [] });
    expect(rankMatches([])).toEqual({ found: null, alts: [] });
  });
});

describe("hierarchy", () => {
  const sro = (label, value = label) => ({ label, value, children: [] });
  const H = [
    { label: "Zone 1", value: "1", children: [{ label: "Madurai", value: "m", children: [sro("Melur"), sro("Usilampatti")] }] },
    { label: "Zone 2", value: "2", children: [{ label: "Salem", value: "s", children: [sro("Attur")] }] },
  ];
  it("guessHierarchy picks the best district across zones and the SRO by taluk", () => {
    const g = guessHierarchy(H, { district: "Madurai", taluk: "Melur" });
    expect(g.zone.value).toBe("1");
    expect(g.dist.label).toBe("Madurai");
    expect(g.sro.label).toBe("Melur");
  });
  it("tolerates transliteration (y/i, doubled letters)", () => {
    const g = guessHierarchy(H, { district: "Salem", taluk: "Atur" });
    expect(g.dist.label).toBe("Salem");
    expect(g.sro.label).toBe("Attur");
  });
  it("nothing similar: all null", () => {
    expect(guessHierarchy(H, { district: "Zzzzzz", taluk: "Qqqq" })).toEqual({ zone: null, dist: null, sro: null });
  });
  it("resolveCodes", () => {
    const r = resolveCodes(H, { zone_code: "1", district_code: "m", sro_code: "Usilampatti" });
    expect(r.z.value).toBe("1");
    expect(r.d.value).toBe("m");
    expect(r.s.label).toBe("Usilampatti");
    expect(resolveCodes(H, { zone_code: "9" })).toEqual({ z: undefined, d: undefined, s: undefined });
  });
});

describe("request / facts", () => {
  const z = { label: "Zone", value: "z1" },
    d = { label: "Dist", value: "d1" },
    s = { label: "SRO", value: "s1" },
    v = { label: "Village", value: "v1" };
  it("start body", () => {
    expect(startBody({ z, d, s, v, from: "1996-01-01", to: "2026-06-14", survey: " 12 ", subdiv: " 3A " })).toEqual({
      search_mode: "survey",
      zone: "Zone",
      district: "Dist",
      sro: "SRO",
      village: "Village",
      zone_code: "z1",
      district_code: "d1",
      sro_code: "s1",
      village_code: "v1",
      ec_start_date: "1996-01-01",
      ec_end_date: "2026-06-14",
      survey_no: "12",
      sub_division: "3A",
    });
  });
  it("ec fact", () => {
    const now = new Date("2026-01-02T03:04:05Z");
    expect(
      ecFact({ r: { nil: 1, download_url: "/d" }, z, d, s, v, from: "a", to: "b", survey: " 5 ", subdiv: "", now }),
    ).toEqual({
      when: "2026-01-02T03:04:05.000Z",
      nil: true,
      pdf: false,
      download_url: "/d",
      message: "",
      zone: "Zone",
      reg_district: "Dist",
      sro: "SRO",
      reg_village: "Village",
      from: "a",
      to: "b",
      survey: "5",
      subdiv: "",
    });
    expect(ecFact({ r: {}, from: "", to: "", survey: "1", subdiv: "" }).sro).toBe("");
  });
  it("nil loans", () => {
    expect(nilLoans()).toEqual({
      verdict: "No documents registered in the EC period.",
      open_loans: 0,
      loans: [],
      entries: [],
      method: "nil EC",
      unmatched_closers: [],
    });
  });
  it("file name + loans url", () => {
    expect(ecFileName("Ilupur (Old)", "12/3")).toBe("EC_Ilupur_Old__S12-3.pdf");
    expect(ecFileName("", "7")).toBe("EC_village_S7.pdf");
    expect(loansUrl("/api/docs/ec/download/abc")).toBe("/api/docs/ec/loans/abc");
  });
});

describe("loan table", () => {
  it("row for open / closed / other", () => {
    expect(loanRow({ doc_no: "1/2020", date: "d", nature: "Mortgage", claimant: "Bank", amount: "5,00,000", status: "open" })).toEqual({
      docNo: "1/2020",
      date: "d",
      nature: "Mortgage",
      claimant: "Bank",
      amount: "₹5,00,000",
      cls: "open",
      status: "OPEN",
    });
    const c = loanRow({ doc_no: "2", status: "closed", closed_by: ["9/2021", "10/2021"] });
    expect(c.status).toBe("closed by 9/2021, 10/2021");
    expect(c.amount).toBe("");
    expect(c.claimant).toBe("");
    expect(loanRow({ doc_no: "3" })).toMatchObject({ cls: "", status: "" });
  });
  it("closed without closed_by still renders the row instead of failing the whole loan check", () => {
    expect(loanRow({ status: "closed" }).status).toBe("closed");
  });
  it("view with open loans", () => {
    const v = loanView({
      verdict: "1 open loan",
      open_loans: 1,
      method: "ai:claude (claude-sonnet-5-5)",
      note: "n",
      loans: [{ doc_no: "1", status: "open" }],
      entries: [{ doc_no: "1", date: "d", nature: "Mortgage", kind: "loan" }],
      unmatched_closers: ["7", "8"],
    });
    expect(v.cls).toBe("bad");
    expect(v.open).toBe(1);
    expect(v.method).toBe("Claude (claude-sonnet-5-5)");
    expect(v.note).toBe("n");
    expect(v.unmatched).toBe("7, 8");
    expect(v.loans).toHaveLength(1);
    expect(v.all).toEqual([{ docNo: "1", date: "d", nature: "Mortgage", kind: "loan" }]);
  });
  it("view without loans", () => {
    const v = loanView({ verdict: "No loans", method: "rules" });
    expect(v).toMatchObject({ cls: "good", open: 0, method: "rules on this computer", note: "", unmatched: "", loans: [], all: [] });
    expect(loanView({ method: "" }).method).toBe("–");
  });
});
