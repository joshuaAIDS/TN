import { describe, it, expect } from "vitest";
import {
  eservicesBody,
  tslrBody,
  parseSubdivs,
  isMobile,
  isOtp,
  maskMobile,
  pattaFact,
  aregFact,
  fmbFact,
  tslrFacts,
  restrictedLabels,
  wordsText,
} from "./eservices.logic.js";

const p = {
  district: "Madurai",
  taluk: "Melur",
  village: "Iluppur",
  rev_codes: { district: "22", taluk: "03", village: "010" },
};
const base = {
  district: "Madurai",
  taluk: "Melur",
  village: "Iluppur",
  district_code: "22",
  taluk_code: "03",
  village_code: "010",
};

describe("eservicesBody", () => {
  it("areg: survey + sub_division ('-' when empty)", () => {
    expect(eservicesBody("areg", p, { survey: " 12 ", sub: "" })).toEqual({
      ...base,
      mobile_no: "",
      survey_no: "12",
      sub_division: "-",
    });
  });
  it("fmb: subdiv_no", () => {
    expect(eservicesBody("fmb", p, { survey: "12", sub: "2A" }, "9876543210")).toEqual({
      ...base,
      mobile_no: "9876543210",
      survey_no: "12",
      subdiv_no: "2A",
    });
    expect(eservicesBody("fmb", p, { survey: "12", sub: " " }).subdiv_no).toBe("-");
  });
  it("patta by survey / by patta", () => {
    expect(eservicesBody("patta", p, { by: "survey", survey: "12", sub: "", patta: "77" })).toEqual({
      ...base,
      mobile_no: "",
      search_by: "survey",
      survey_no: "12",
      sub_division: "",
      patta_no: "",
    });
    expect(eservicesBody("patta", p, { by: "patta", survey: "12", sub: "1", patta: " 77 " })).toMatchObject({
      search_by: "patta",
      survey_no: "",
      sub_division: "",
      patta_no: "77",
    });
  });
  it("missing rev_codes -> empty codes", () => {
    expect(eservicesBody("fmb", { district: "a", taluk: "b", village: "c" }, { survey: "1" })).toMatchObject({
      district_code: "",
      taluk_code: "",
      village_code: "",
    });
  });
});

describe("tslrBody", () => {
  it("trims and maps", () => {
    expect(tslrBody(p, { town: " Chennai ", ward: "", block: "5", survey: "9", sub: "-" })).toEqual({
      district: "Madurai",
      taluk: "Melur",
      district_code: "22",
      taluk_code: "03",
      town: "Chennai",
      ward_no: "",
      block_no: "5",
      survey_no: "9",
      subdiv_no: "-",
    });
  });
});

describe("parseSubdivs", () => {
  it("reads the sub-division list", () => {
    expect(parseSubdivs("Survey 374 has sub-divisions on eservices: 1, 2, 3. Enter one.")).toEqual(["1", "2", "3"]);
    expect(parseSubdivs("No match. Listed: A, B.")).toEqual(["A", "B"]);
  });
  it("other errors -> []", () => {
    expect(parseSubdivs("Session expired")).toEqual([]);
  });
  it("caps at 40", () => {
    const many = Array.from({ length: 60 }, (_, i) => i + 1).join(", ");
    expect(parseSubdivs(`sub-divisions on eservices: ${many}.`)).toHaveLength(40);
  });
});

describe("validators", () => {
  it("mobile / otp / mask", () => {
    expect(isMobile("9876543210")).toBe(true);
    expect(isMobile("987654321")).toBe(false);
    expect(isMobile("98765432100")).toBe(false);
    expect(isOtp("1234")).toBe(true);
    expect(isOtp("12345678")).toBe(true);
    expect(isOtp("123")).toBe(false);
    expect(isOtp("123456789")).toBe(false);
    expect(maskMobile("9876543210")).toBe("98••••••10");
  });
});

describe("facts shapes", () => {
  const r = {
    fields: { A: "1" },
    summary: { fields: { B: "2" }, surveys: ["s"] },
    rows: [["x", "y", "z"]],
    land: { verdict: "private" },
    pdf_url: "/f.pdf",
  };
  it("patta", () => {
    expect(pattaFact(r, "T")).toEqual({
      when: "T",
      source: "eservices",
      fields: { A: "1", B: "2" },
      rows: [["x", "y", "z"]],
      surveys: ["s"],
    });
    expect(pattaFact({}, "T")).toEqual({ when: "T", source: "eservices", fields: {}, rows: [], surveys: [] });
  });
  it("areg / fmb", () => {
    expect(aregFact(r, "T")).toEqual({ when: "T", land: { verdict: "private" }, fields: { A: "1" } });
    expect(aregFact({}, "T")).toEqual({ when: "T", land: {}, fields: {} });
    expect(fmbFact(r, "T")).toEqual({ when: "T", pdf_url: "/f.pdf" });
  });
  it("patta / areg keep the portal PDF link when there is one", () => {
    expect(pattaFact({ pdf_available: true }, "T", "ab-12").pdf_url).toBe("/api/docs/patta/download/ab-12");
    expect(aregFact({ pdf_available: true }, "T", "ab-12").pdf_url).toBe("/api/docs/areg/download/ab-12");
    expect(pattaFact({ pdf_available: false }, "T", "ab-12")).not.toHaveProperty("pdf_url");
    expect(pattaFact({ pdf_available: true }, "T")).not.toHaveProperty("pdf_url");
  });
  it("tslr fills patta / areg only when missing", () => {
    const r2 = { ...r, picked: { ward_no: "3" } };
    const a = tslrFacts(r2, {}, "T");
    expect(a.patta.source).toBe("tslr");
    expect(a.tslr).toEqual({ when: "T", picked: { ward_no: "3" }, land: { verdict: "private" } });
    expect(a.areg).toEqual({ source: "tslr", when: "T", land: { verdict: "private" }, fields: {} });
    const b = tslrFacts(r2, { patta: {}, areg: {} }, "T");
    expect(b.patta).toBeUndefined();
    expect(b.areg).toBeUndefined();
    expect(b.tslr).toBeDefined();
  });
});

describe("A-Register text", () => {
  it("restricted labels keep only the blocking flags", () => {
    const L = { labels: ["Temple", "Dry", "Road"], flags: ["temple", "dry", "road"] };
    expect(restrictedLabels(L)).toEqual(["Temple", "Road"]);
    expect(restrictedLabels({})).toEqual([]);
  });
  it("words found", () => {
    expect(wordsText({ words: { temple: ["a", "b"], road: ["c"] } })).toBe("temple: a, b · road: c");
    expect(wordsText({})).toBe("");
  });
});
