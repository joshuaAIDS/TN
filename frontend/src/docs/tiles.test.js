import { describe, it, expect } from "vitest";
import { aregTile, loanTile, waqfTile, hrceTile } from "./tiles.js";
import { fmtDay, fmtWhen } from "../lib/format.js";

describe("record tiles use the shared tones", () => {
  it("nothing fetched has no tone", () => {
    expect(loanTile({})).toEqual({ tone: "", text: "Loans in EC" });
    expect(aregTile({}).tone).toBe("");
    expect(waqfTile({}).tone).toBe("");
    expect(hrceTile({}).tone).toBe("");
  });
  it("A-Register: restricted red, private green, anything unclear amber", () => {
    const t = (verdict) => aregTile({ areg: { land: { verdict } } });
    expect(t("restricted").tone).toBe("bad");
    expect(t("private").tone).toBe("good");
    expect(t("check")).toEqual({ tone: "warn", text: "Check land type" });
    expect(t("unknown").tone).toBe("warn");
  });
  it("Waqf: listed red, possible match amber, not listed green; no exclamation marks", () => {
    expect(waqfTile({ waqf: { status: "waqf" } })).toEqual({ tone: "bad", text: "Waqf land" });
    expect(waqfTile({ waqf: { status: "check" } }).tone).toBe("warn");
    expect(waqfTile({ waqf: { status: "clear" } })).toEqual({ tone: "good", text: "Not Waqf-listed" });
  });
  it("HR&CE temple land: listed red, possible match amber, not listed green", () => {
    expect(hrceTile({ hrce: { status: "hrce" } })).toEqual({ tone: "bad", text: "Temple land" });
    expect(hrceTile({ hrce: { status: "check" } })).toEqual({ tone: "warn", text: "Temple: confirm" });
    expect(hrceTile({ hrce: { status: "clear" } })).toEqual({ tone: "good", text: "Not HR&CE-listed" });
    expect(hrceTile({ hrce: { status: "clear", state: "AP" } })).toEqual({ tone: "good", text: "Not temple-listed" });
  });
  it("loans", () => {
    expect(loanTile({ loans: { open_loans: 1 } })).toEqual({ tone: "bad", text: "1 open loan" });
    expect(loanTile({ loans: { open_loans: 0 } }).tone).toBe("good");
  });
});

describe("dates", () => {
  it("one format everywhere, empty for missing or invalid dates", () => {
    expect(fmtWhen("2026-11-27T07:10:00Z")).toMatch(/^27 Nov 2026, \d{1,2}:\d{2}\s?(am|pm)$/i);
    expect(fmtDay("2026-11-27T07:10:00Z")).toBe("27 Nov 2026");
    expect(fmtWhen(null)).toBe("");
    expect(fmtWhen("nonsense")).toBe("");
  });
});
