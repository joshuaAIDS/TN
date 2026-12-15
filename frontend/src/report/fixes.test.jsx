// Regression tests for the bugs fixed in the report review, and the shared per-report model.
import { render, cleanup } from "@testing-library/react";
import * as L from "./logic.js";
import { EcBody } from "./page/cards/EcBody.jsx";
import { FmbCard } from "./page/cards/FmbCard.jsx";
import { TasmacBody } from "./bodies/TasmacBody.jsx";
import { plot, ecOpen, loansOpen } from "./logic/testFixtures.js";

afterEach(cleanup);

const NOW = new Date("2026-03-05T10:00:00Z");
const byId = (p, f) => L.byId(L.resolveChecks(p, f, NOW));

describe("report model", () => {
  it("is derived once per plot, facts and open time, and shared by the modal and the page", () => {
    const p = plot(),
      f = { ec: ecOpen, loans: loansOpen };
    const a = L.reportModel(p, f, NOW);
    expect(L.reportModel(p, f, NOW)).toBe(a);
    expect(L.reportModel(p, { ...f }, NOW)).not.toBe(a);
    expect(L.reportModel(p, undefined, NOW).f).toBe(L.reportModel(p, null, NOW).f);
  });
});

describe("dates", () => {
  it("a record fetched on a date with no time is not shown with an invented time", () => {
    expect(L.dateTime("2026-02-20")).toBe("20 Feb 2026");
  });
  it("the report reference uses the local calendar day, like the date printed on the page", () => {
    const justAfterMidnight = new Date(2026, 2, 5, 0, 30);
    expect(L.reportId(plot(), justAfterMidnight)).toBe("LV-20260305-987");
  });
});

describe("rule wording", () => {
  const sc = (p, f) => L.score(p, f, L.resolveChecks(p, f, NOW));
  it("a loan without a date does not leave an empty 'registered' clause", () => {
    const f = { ec: ecOpen, loans: { ...loansOpen, loans: [{ doc_no: "9/2020", nature: "Mortgage", amount: "100", status: "open", closed_by: [] }] } };
    const t = L.ruleText(plot(), f, sc(plot(), f));
    expect(t.to_confirm[0].detail).toBe("Mortgage for ₹100. No receipt or release naming it was found in this EC.");
  });
  it("asks for an eCourts search only when none was run", () => {
    const searched = {
      ecourts: { searches: [{ party_name: "A", complex: "C", year: "2021", verdict: "no_match", cases: [], fetched_at: "2026-03-01T09:00:00Z" }] },
    };
    const step = /Search eCourts/;
    expect(L.ruleText(plot(), {}, sc(plot(), {})).next_steps.some((s) => step.test(s))).toBe(true);
    expect(L.ruleText(plot(), searched, sc(plot(), searched)).next_steps.some((s) => step.test(s))).toBe(false);
  });
  it("counts are pluralised properly", () => {
    const f = { ec: ecOpen, loans: { ...loansOpen, open_loans: 1, entries: loansOpen.entries.slice(0, 1) } };
    const s = L.ruleText(plot(), f, sc(plot(), f)).summary;
    expect(s).toContain("lists 1 document.");
    expect(s).toContain("1 loan document has no matching receipt or release in the EC, so it may still be open.");
    expect(s).not.toMatch(/\(s\)/);
  });
});

describe("check findings", () => {
  it("one unmatched release reads in the singular", () => {
    const C = byId(plot(), { ec: ecOpen, loans: { open_loans: 0, entries: [], loans: [], unmatched_closers: ["9/9"] } });
    expect(C.encumbrance.finding).toBe("1 release in the EC names no loan in this period");
  });
  it("a pending case without a case number has no doubled space", () => {
    const f = {
      ecourts: {
        searches: [{ party_name: "A", complex: "C", year: "2021", verdict: "pending_case", cases: [{ status: "Pending", court: "Munsif Court", match: { level: "high", party: "A" } }] }],
      },
    };
    expect(byId(plot(), f).ecourts.finding).toBe("Pending case in Munsif Court names A");
  });
  it("an HT corridor without a recorded distance does not print 'undefined'", () => {
    const C = byId(plot({ power: { status: "corridor", corridor: [{ kv: 33 }], crosses: [], near: [] } }), {});
    expect(C.ht_line.finding).toBe("Inside the safety corridor of a 33 kV HT line");
  });
});

describe("cards with partial records", () => {
  it("EC: a released loan without its release list does not crash", () => {
    const L2 = { open_loans: 0, entries: [], loans: [{ doc_no: "1/1", status: "closed" }] };
    const { container } = render(<EcBody p={plot({ survey_no: "123" })} ec={ecOpen} L={L2} />);
    expect(container.querySelector(".tag.ok").textContent).toBe("Released");
    expect(container.textContent).not.toContain("EC read by");
  });
  it("FMB: no link when the sketch has no PDF address", () => {
    const { container } = render(<FmbCard f={{ fmb: { when: "2024-01-01" } }} c={{ id: "fmb", status: "clear", badge: "Fetched" }} />);
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent).toContain("checked 1 Jan 2024");
  });
  it("TASMAC: missing counts and warnings do not crash", () => {
    const T = { status: "ok", look_m: 5000, source: "S", note: "", nearest: { no: "1", distance_m: 400, direction: "N", conf: "low" } };
    const { container } = render(<TasmacBody p={{ tasmac: T }} />);
    expect(container.textContent).toContain("400 m N");
  });
});
