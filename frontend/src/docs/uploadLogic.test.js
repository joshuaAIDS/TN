import { vi } from "vitest";
import {
  sameSurvey,
  docPlace,
  scoreVillages,
  locatePlot,
  docOnlyParcel,
  factsFromUpload,
} from "./uploadLogic.js";
import { nameKey } from "../lib/names.js";

describe("sameSurvey", () => {
  it("accepts empty / missing lists", () => {
    expect(sameSurvey(undefined, "12")).toBe(true);
    expect(sameSurvey([], "12")).toBe(true);
  });
  it("compares the base survey, case-insensitively", () => {
    expect(sameSurvey(["12/3A", "40"], " 12 ")).toBe(true);
    expect(sameSurvey(["12/3"], "13")).toBe(false);
    expect(sameSurvey(["12a"], "12A")).toBe(true);
  });
});

describe("docPlace", () => {
  it("reads an EC", () => {
    const d = docPlace({
      kind: "ec",
      ec: { reg_village: "Velachery", reg_village_en: "Velachery", survey: "12/3, 14" },
    });
    expect(d).toEqual({
      village: "Velachery",
      village_en: "Velachery",
      district: "",
      survey: "12/3",
      all_surveys: "12/3, 14",
    });
  });
  it("reads a Patta", () => {
    const d = docPlace({
      kind: "patta",
      patta: { fields: { Village: "V", District: "D", Taluk: "T" }, surveys: ["5/1", "6"] },
    });
    expect(d).toEqual({ village: "V", district: "D", taluk: "T", survey: "5/1" });
    expect(docPlace({ kind: "patta" })).toEqual({ village: "", district: "", taluk: "", survey: "" });
    expect(docPlace({ kind: "ec" }).survey).toBe("");
  });
});

describe("locatePlot", () => {
  const vill = (name, code, extra = {}) => ({ name, code, taluk: "", district: "", ...extra });
  it("no village in the document -> nothing", async () => {
    expect(await locatePlot({ village: "", survey: "1" })).toEqual({ parcel: null, candidates: [] });
  });
  it("takes a confident match", async () => {
    const parcel = { id: 1 };
    const search = vi.fn().mockResolvedValue([vill("Vilathuppatti", "A"), vill("Zzz", "B")]);
    const find = vi.fn().mockResolvedValue(parcel);
    const r = await locatePlot(
      { village: "Vilathuppatty", survey: "7" },
      { searchVillages: search, findAndShow: find },
    );
    expect(find).toHaveBeenCalledWith("A", "7");
    expect(r.parcel).toBe(parcel);
  });
  it("falls back to shorter search terms", async () => {
    const search = vi
      .fn()
      .mockRejectedValueOnce(new Error("x"))
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([vill("Alandur", "C")]);
    const find = vi.fn().mockResolvedValue(null);
    const r = await locatePlot(
      { village: "Alandurxxxx", survey: "1" },
      { searchVillages: search, findAndShow: find },
    );
    expect(search.mock.calls.map((c) => c[0])).toEqual(["Alandurxxxx", "Alandu", "Alan"]);
    expect(r.parcel).toBe(null);
    expect(r.candidates.map((c) => c.code)).toEqual(["C"]);
  });
  it("asks when two villages are close", async () => {
    const search = vi.fn().mockResolvedValue([vill("Velachery", "A"), vill("Velachery", "B")]);
    const find = vi.fn();
    const r = await locatePlot({ village: "Velachery", survey: "1" }, { searchVillages: search, findAndShow: find });
    expect(find).not.toHaveBeenCalled();
    expect(r.candidates).toHaveLength(2);
  });
  it("does not auto-pick without a survey", async () => {
    const search = vi.fn().mockResolvedValue([vill("Velachery", "A")]);
    const find = vi.fn();
    const r = await locatePlot({ village: "Velachery", survey: "" }, { searchVillages: search, findAndShow: find });
    expect(find).not.toHaveBeenCalled();
    expect(r.candidates).toHaveLength(1);
  });
});

describe("scoreVillages", () => {
  it("district / taluk bonuses and the prefix rule", () => {
    const list = [
      { name: "Velachery", code: "1", taluk: "Guindy", district: "Chennai" },
      { name: "Velamma", code: "2", taluk: "", district: "" },
      { name: "Other", code: "3" },
    ];
    const s = scoreVillages(list, { village: "Velachery", district: "Chennai", taluk: "Guindy" });
    expect(s[0].code).toBe("1");
    expect(s[0].score).toBeCloseTo(1.25);
    expect(s.map((x) => x.code)).toEqual(["1"]); // "velam" is neither similar enough nor starts with "velac"
  });
  it("nameKey", () => {
    expect(nameKey("Vilathuppatty (East)")).toBe("vilathupati");
  });
});

describe("docOnlyParcel", () => {
  it("splits survey / subdivision", () => {
    const p = docOnlyParcel({ village: "V", survey: "12/3/4", district: "D" }, { ec: { sro: "S" } });
    expect(p).toMatchObject({ id: null, geometry: null, survey_no: "12", subdiv: "3/4", village: "V", sro: "S", district: "D" });
    const q = docOnlyParcel({}, {});
    expect(q).toMatchObject({ survey_no: "–", subdiv: "", village: "–" });
  });
});

describe("factsFromUpload", () => {
  it("EC", () => {
    const f = factsFromUpload(
      { kind: "ec", filename: "a.pdf", download_url: "/d", loans: { open_loans: 1 }, ec: { nil: true, survey: "" } },
      { survey_no: "9" },
      "T",
    );
    expect(f.loans).toEqual({ open_loans: 1 });
    expect(f.ec).toMatchObject({
      source: "upload",
      when: "T",
      nil: true,
      pdf: true,
      survey: "9",
      message: "No Documents registered during the Search Period.",
    });
  });
  it("Patta", () => {
    const f = factsFromUpload({ kind: "patta", filename: "p.pdf", method: "rules", patta: { surveys: ["1"] } }, {}, "T");
    expect(f).toEqual({
      patta: { source: "upload", filename: "p.pdf", when: "T", fields: {}, rows: [], surveys: ["1"], method: "rules" },
    });
  });
});
