// Extra pure helpers (derived from legacy open()).
import * as L from "../logic.js";
import { plot, docPlot, rwClear, waterInside, ecOpen, loansOpen, patta, fmb, guidelineOk, waqf, areg } from "./testFixtures.js";

describe("extra pure helpers (derived from legacy open())", () => {
  it("reportId", () => {
    const now = new Date("2026-03-05T10:00:00Z");
    expect(L.reportId(plot(), now)).toBe("LV-20260305-987");
    expect(L.reportId(docPlot, now)).toBe("LV-20260305-DOC" + String(now.getTime()).slice(-5));
  });
  it("barFill", () => {
    expect(L.barFill({ pts: 15, max: 30, done: false }).cls).toBe("na");
    expect(L.barFill({ pts: 0, max: 30 })).toEqual({ pct: "0", cls: "z" });
    expect(L.barFill({ pts: 25, max: 30 })).toEqual({ pct: "83", cls: "h" });
    expect(L.barFill({ pts: 5, max: 30 })).toEqual({ pct: "17", cls: "" });
  });
  it("ecSurveyMismatch / pattaSurveyMismatch", () => {
    expect(L.ecSurveyMismatch({ survey: "123/2, 124" }, plot())).toBe(false);
    expect(L.ecSurveyMismatch({ survey: "99" }, plot())).toBe(true);
    expect(L.pattaSurveyMismatch({ surveys: ["99/1"] }, plot())).toBe(true);
    expect(L.pattaSurveyMismatch({ surveys: ["123/4"] }, plot())).toBe(false);
    expect(L.pattaSurveyMismatch({}, plot())).toBe(false);
  });
  it("checklists: read from the registry", () => {
    const checks = L.resolveChecks(plot({ road_widening: rwClear, water: waterInside }), { ec: ecOpen, loans: loansOpen, patta, fmb });
    const { clear, issues, notChecked, notCovered } = L.checklists(checks);
    expect(clear.map((x) => x.finding)).toContain("No national-highway widening corridor on this survey");
    expect(issues[0].finding).toBe("2 loans in the EC have no recorded release");
    expect(issues.map((x) => x.id)).toContain("water");
    expect(notChecked.map((x) => x.id)).toContain("classification");
    expect(notCovered.map((x) => x.label)).toContain("Court cases and litigation (eCourts, High Court)");
    expect(clear.length + issues.length + notChecked.length).toBe(checks.length);
    const doc = L.checklists(L.resolveChecks(docPlot, {}));
    expect(doc.notChecked.map((x) => x.finding)).toContain("Encumbrance certificate not fetched");
    expect(doc.notChecked.map((x) => x.finding)).toContain("Plot not on the map: boundary, area and road widening not checked");
  });
  it("mergeSummary / summaryErrorMessage", () => {
    const t = { headline: "H", summary: "S", to_confirm: [{ title: "a" }], next_steps: ["n"] };
    const m = L.mergeSummary(t, { summary: "AI S", next_steps: [], written_by: "Claude" });
    expect(m.headline).toBe("H");
    expect(m.summary).toBe("AI S");
    expect(m.to_confirm).toBe(t.to_confirm);
    expect(m.next_steps).toBe(t.next_steps);
    expect(m.writtenBy).toBe("Claude");
    expect(m.footer).toContain("drafted by Claude from the facts");
    expect(L.summaryErrorMessage(500, { detail: "boom" })).toBe("boom");
    expect(L.summaryErrorMessage(502, { detail: [{}] })).toBe("HTTP 502");
    expect(L.summaryErrorMessage(500, {})).toBe("HTTP 500");
  });
});

import { score as score2 } from "./score.js";
import { contradiction } from "./aiConsistency.js";

describe("factsForAI: what was not checked", () => {
  it("does not call guideline value or the Waqf register unchecked when their facts exist", () => {
    const f = { guideline: guidelineOk, waqf: waqf("clear"), areg: areg("private") };
    const list = L.factsForAI(plot(), f, score2(plot(), f)).not_checked_by_this_tool.join(" | ");
    expect(list).not.toMatch(/guideline/i);
    expect(list).not.toMatch(/waqf/i);
    expect(list).not.toMatch(/A-Register/);
    expect(list).toMatch(/Court cases/);
  });
  it("lists them when their facts are missing", () => {
    const list = L.factsForAI(plot(), {}, score2(plot(), {})).not_checked_by_this_tool.join(" | ");
    expect(list).toMatch(/Guideline value/);
    expect(list).toMatch(/Waqf/);
  });
});

describe("score: completeness, hard stops, AI consistency", () => {
  const plot = { road_widening: { status: "clear" } };
  it("reports incomplete when checks are missing", () => {
    const s = score2(plot, {});
    expect(s.incomplete).toBe(true);
    expect(s.checksDone).toBe(1);
    expect(s.checksTotal).toBe(5);
  });
  it("Waqf listing forces HIGH even when points are low", () => {
    const s = score2(plot, { waqf: { status: "waqf" }, patta: { rows: [] }, fmb: {} });
    expect(s.baseLevel).not.toBe("HIGH");
    expect(s.level).toBe("HIGH");
    expect(s.hardStops.map((h) => h.id)).toEqual(["waqf"]);
  });
  it("notified acquisition forces HIGH", () => {
    expect(score2({ road_widening: { status: "notified" } }, {}).level).toBe("HIGH");
  });
  const at = (p, f) => {
    const s = score2(p, f);
    return { verdict: s.verdict, checks: s.checks };
  };
  it("rejects reassuring AI text while the verdict is not clear or a check is adverse", () => {
    const bad = at(plot, { waqf: { status: "waqf" } });
    for (const t of ["Low risk, all clear", "The plot has a clear title.", "No issues were found.", "No blocking issue in the records.", "Good to buy."])
      expect(contradiction(bad, t)).not.toBe("");
    expect(contradiction(bad, "Open loans need checking")).toBe("");
    expect(contradiction(at({}, {}), "This land is safe to buy")).not.toBe("");
  });
  it("rejects text that calls an adverse check clear", () => {
    const loans = at(plot, { ec: { from: "1990-01-01", to: "2024-01-01" }, loans: { open_loans: 1 } });
    expect(contradiction(loans, "The EC shows no loans on the land.")).toMatch(/Loans and charges/);
    expect(contradiction(loans, "One loan has no recorded release.")).toBe("");
  });
  it("rejects alarming text for a no-blocking-issue verdict", () => {
    const ok = { verdict: { id: "clear", label: "No blocking issue found in the records checked" }, checks: [] };
    expect(contradiction(ok, "High risk, avoid")).not.toBe("");
    expect(contradiction(ok, "No issues were found in the records checked.")).toBe("");
  });
});
