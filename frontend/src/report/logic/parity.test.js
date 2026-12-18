// legacy/report.js (run in a Node vm) still sets the score points, the ownership reading and the facts sent to the
// summary service. Its wording (rule text, score notes, the EC date format, guideline source name) has since been
// revised; the current wording is pinned by the snapshots below.
import * as L from "../logic.js";
import { LG } from "./testSupport.js";
import { fixtures } from "./testFixtures.js";

const withoutWording = (facts, level) => {
  // soil, plot_shape and hrce_temple_lands: added after the legacy report, so legacy has no such facts
  const { not_checked_by_this_tool, checks, verdict, soil, plot_shape, hrce_temple_lands, ...rest } = facts;
  return {
    ...rest,
    encumbrance_certificate: { ...rest.encumbrance_certificate, period: undefined },
    risk_score: { ...rest.risk_score, level, parts: rest.risk_score.parts.map((x) => x.replace(/ \(.*\)$/, "")) },
  };
};
const legacyFacts = (facts) => {
  const { not_checked_by_this_tool, ...rest } = facts;
  return withoutWording({ ...rest, checks: [], verdict: {} }, rest.risk_score.level);
};
const json = (x) => JSON.parse(JSON.stringify(x));

describe("legacy vs current: data parity on fixtures", () => {
  for (const [name, [p, f]] of Object.entries(fixtures)) {
    describe(name, () => {
      const sc = LG.score(p, f);
      const n = L.score(p, f);
      it("score points and base level match legacy (hard stops may only raise the level)", () => {
        expect(n.cats.map(({ name, pts, max }) => ({ name, pts, max }))).toEqual(sc.cats.map(({ name, pts, max }) => ({ name, pts, max })));
        expect(n.total).toBe(sc.total);
        expect(n.baseLevel).toBe(sc.level);
      });
      it("facts for the summary service match legacy", () =>
        expect(json(withoutWording(L.summaryRequest(p, f, n).facts, sc.level))).toEqual(json(legacyFacts(LG.factsForAI(p, f, sc)))));
      it("ownership", () => expect(L.ownership(f)).toEqual(LG.ownership(f)));
      it("gvFacts (apart from the source name)", () => {
        const strip = (g) => (g ? { ...g, source: undefined } : g);
        expect(strip(L.gvFacts(f))).toEqual(strip(LG.gvFacts(f)));
      });
      it("rule wording and score notes", () =>
        expect({ ruleText: L.ruleText(p, f, n), notes: n.cats.map((c) => c.note) }).toMatchSnapshot());
    });
  }
});
