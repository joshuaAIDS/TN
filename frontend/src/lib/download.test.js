import { describe, it, expect } from "vitest";
import { docLabel, fileName } from "./download.js";
import { originalDocs, soloCss, SECTIONS } from "../report/sections.js";

describe("download names", () => {
  it("label and file name", () => {
    expect(docLabel("Patta", { survey_no: "12", subdiv: "3", village: "Kovur" })).toBe("Patta, survey 12/3, Kovur");
    expect(docLabel("FMB sketch", {})).toBe("FMB sketch");
    expect(fileName("Patta, survey 12/3, Kovur")).toBe("Patta_survey-12-3_Kovur.pdf");
    expect(fileName("")).toBe("document.pdf");
  });
});

describe("report sections", () => {
  it("ids are unique", () => {
    const ids = SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("solo print css names the section", () => {
    expect(soloCss("patta")).toContain('[data-sec="patta"]');
    expect(soloCss("patta")).toMatch(/^@media print/);
  });
  it("original documents: only the ones with a link", () => {
    expect(originalDocs({})).toEqual([]);
    const d = originalDocs({ patta: { pdf_url: "/p" }, fmb: { pdf_url: "/f" }, ec: { download_url: "/e" }, areg: {} });
    expect(d.map((x) => [x.id, x.url])).toEqual([
      ["patta", "/p"],
      ["fmb", "/f"],
      ["ec", "/e"],
    ]);
  });
});
