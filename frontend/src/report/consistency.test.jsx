// Cross-section consistency: every section of the report reads the same check records, so on every fixture the
// score, hard stops, verdict, red flags, coverage, card badges, chips, rule wording and AI facts must agree.
import { render, cleanup } from "@testing-library/react";
import ReportPage from "./ReportPage.jsx";
import * as L from "./logic.js";
import { STATUS_CLASS } from "./logic/checkStatus.js";
import { landChips } from "./logic/landClass.js";
import { contradiction } from "./logic/aiConsistency.js";
import { fixtures, plot, patta, ecOpen, loansClosed, ecNil, loansNil } from "./logic/testFixtures.js";

const caseRow = (level, status, extra = {}) => ({
  case: "OS 12/2021",
  case_type: "OS",
  case_no: "12",
  case_year: "2021",
  court: "District Munsif Court, Tambaram",
  petitioner: "Murugan Selvam",
  respondent: "Kumar",
  cnr: "TNCH010012342021",
  status,
  next_hearing: status === "Pending" ? "2026-04-01" : "",
  match: { level, reason: "name and father's name", party: "Murugan Selvam", side: "petitioner", named: true },
  ...extra,
});
const search = (verdict, cases, extra = {}) => ({
  fetched_at: "2026-03-01T09:00:00Z",
  source: "eCourts (services.ecourts.gov.in)",
  source_url: "https://services.ecourts.gov.in",
  district: "Chengalpattu",
  complex: "Combined Courts, Tambaram",
  party_name: "Murugan Selvam",
  year: "2021",
  case_status: "Both",
  verdict,
  counts: { cases: cases.length },
  truncated: false,
  cases,
  ...extra,
});
const ecourts = (...searches) => ({ ecourts: { fetchedAt: searches[0].fetched_at, source: searches[0].source, searches } });
const zone = (status, extra = {}) => ({
  status,
  inside: status === "inside" ? [{ name: "Beach to Tambaram line", kind: "railway", length_m: 40 }] : [],
  near: status === "near" ? [{ name: "", kind: "railway", distance_m: 120 }] : [],
  nearest: status === "clear" ? { name: "", kind: "railway", distance_m: 900 } : null,
  near_m: 200,
  look_m: 1000,
  source: "OpenStreetMap contributors (ODbL)",
  dataset_date: "2026-02-15",
  approximate: true,
  ...extra,
});
const floodOf = (status) => ({
  status,
  zone: status,
  zones: ["high", "moderate", "low"].includes(status) ? [{ zone: status, overlap_m2: 400, pct: 60 }] : [],
  mapped_pct: 100,
  source: "Greater Chennai Corporation flood hazard map",
  licence: "ODbL",
  url: "https://example.org/flood",
  dataset_date: "2023-12",
  fetched_at: "2026-02-20",
});

afterEach(cleanup);

const NOW = new Date("2026-03-05T10:00:00Z");
const RANK = { LOW: 0, MEDIUM: 1, HIGH: 2 };

const extra = {
  "patta land type poramboke (no A-Register)": [plot(), { patta: { ...patta, fields: { ...patta.fields, "Land type": "Poramboke" } } }],
  "A-Register natham": [plot(), { patta, areg: { source: "areg", when: "2024-01-01", land: { verdict: "check", flags: [], labels: ["Natham"] } } }],
  "eCourts pending, likely the same person": [plot(), ecourts(search("pending_case", [caseRow("high", "Pending")]))],
  "eCourts pending, same name only": [plot(), ecourts(search("pending_case", [caseRow("medium", "Pending")]))],
  "eCourts possible namesake": [plot(), ecourts(search("possible_match", [caseRow("low", "Pending")]))],
  "eCourts no match in two searches": [plot(), ecourts(search("no_match", []), search("no_match", [caseRow("none", "Disposed")], { year: "2019" }))],
  "eCourts no match but cut off": [plot(), ecourts(search("no_match", [], { truncated: true }))],
  "flood high": [plot({ flood: floodOf("high") }), {}],
  "flood moderate": [plot({ flood: floodOf("moderate") }), {}],
  "flood low": [plot({ flood: floodOf("low") }), {}],
  "flood not mapped": [plot({ flood: floodOf("not_mapped") }), {}],
  "flood not loaded": [plot({ flood: { status: "not_loaded" } }), {}],
  "railway inside": [plot({ railway: zone("inside") }), {}],
  "railway near": [plot({ railway: zone("near") }), {}],
  "railway clear, others not loaded": [
    plot({ railway: zone("clear"), aerodrome: { status: "not_loaded" }, quarry: { status: "not_loaded" }, defence: { status: "not_loaded" } }),
    {},
  ],
  "defence inside, quarry inside, aerodrome near": [
    plot({
      defence: zone("inside", { inside: [{ name: "", kind: "military", overlap_m2: 300, pct: 25 }] }),
      quarry: zone("inside"),
      aerodrome: zone("near", { near_m: 5000 }),
    }),
    {},
  ],
  "EC with parent surveys": [plot(), { ec: { ...ecNil, parent_surveys: ["123/2", "123"] }, loans: loansNil }],
  "EC under 30 years, owner matches": [
    plot(),
    { ec: { ...ecOpen, from: "2010-01-01" }, loans: loansClosed, patta: { ...patta, fields: { "Owner(s)": "B Kumar" } } },
  ],
  "HR&CE temple land listed": [
    plot(),
    {
      patta,
      hrce: {
        status: "hrce",
        when: "2026-03-01T10:00:00Z",
        scope: "village",
        institutions_found: 1,
        institutions_checked: 1,
        land_rows_read: 4,
        source: "HR&CE",
        searched: { village: "Ambattur", survey_no: "123", sub_division: "2" },
        matches: [{ temple_id: 101, temple_name: "Arulmigu Temple", village: "Ambattur", survey: "123", subdiv: "2", extent: "0.50" }],
      },
    },
  ],
  "HR&CE clear": [
    plot(),
    {
      patta,
      hrce: {
        status: "clear",
        when: "2026-03-01T10:00:00Z",
        scope: "village",
        institutions_found: 1,
        institutions_checked: 1,
        land_rows_read: 4,
        source: "HR&CE",
        searched: { village: "Ambattur", survey_no: "123", sub_division: "2" },
        matches: [],
        check: [],
      },
    },
  ],
};
const all = { ...fixtures, ...extra };

describe("cross-section consistency", () => {
  for (const [name, [p, f]] of Object.entries(all)) {
    describe(name, () => {
      const checks = L.resolveChecks(p, f, NOW);
      const C = L.byId(checks);
      const sc = L.score(p, f, checks);
      const lists = L.checklists(checks);
      const v = sc.verdict;

      it("hard stops are exactly the checks with a floor, and the level respects them", () => {
        expect(sc.hardStops.map((h) => h.id)).toEqual(checks.filter((c) => c.floor).map((c) => c.id));
        for (const c of checks) {
          if (c.floor) expect(c.status).toBe("adverse");
          if (c.status === "adverse" && c.severity === "critical") expect(c.floor).toBe("HIGH");
          if (c.floor) expect(RANK[sc.level]).toBeGreaterThanOrEqual(RANK[c.floor]);
          if (c.status === "not_checked" || c.status === "clear") expect(c.severity).toBeNull();
          else expect(c.severity).toBeTruthy();
        }
      });

      it("the verdict follows the registry and never reads better than the level", () => {
        const adverse = checks.filter((c) => c.status === "adverse");
        expect(v.id === "stop").toBe(adverse.some((c) => c.severity === "critical"));
        if (adverse.length) expect(["stop", "resolve"]).toContain(v.id);
        if (v.id === "clear") {
          expect(sc.level).toBe("LOW");
          expect(sc.hardStops).toEqual([]);
          expect(C.ec_coverage.status).toBe("clear");
          expect(C.owner_match.status).toBe("clear");
          expect(lists.issues.filter((c) => c.severity !== "minor")).toEqual([]);
        }
      });

      it("score parts mark a record as done exactly when its check was done", () => {
        const done = Object.fromEntries(sc.cats.map((c) => [c.name, c.done]));
        expect(done["Road widening / HT line"]).toBe(C.road.status !== "not_checked");
        expect(done["Title / Patta"]).toBe(C.patta.status !== "not_checked");
        expect(done["Boundary / FMB"]).toBe(C.fmb.status !== "not_checked");
        expect(done["EC coverage"]).toBe(C.ec_coverage.status !== "not_checked");
        expect(done.Encumbrance).toBe(C.encumbrance.status !== "not_checked");
      });

      it("coverage lists partition the checks", () => {
        expect(lists.clear.length + lists.issues.length + lists.notChecked.length).toBe(checks.length);
      });

      it("AI facts carry the same statuses and the same not-checked list", () => {
        const facts = L.factsForAI(p, f, sc);
        expect(facts.checks.map((c) => [c.id, c.status])).toEqual(checks.map((c) => [c.id, c.status]));
        expect(facts.verdict.label).toBe(v.label);
        for (const c of checks) expect(facts.not_checked_by_this_tool.includes(c.label)).toBe(c.status === "not_checked");
        for (const n of L.notCovered(checks)) expect(facts.not_checked_by_this_tool).toContain(n.label);
        expect(JSON.stringify(facts.checks)).not.toMatch(/Murugan|Selvam/); // no personal names to the AI
        expect(JSON.stringify(facts.verdict)).not.toMatch(/Murugan|Selvam/);
      });

      it("the rule wording carries the verdict and passes its own guard", () => {
        const t = L.ruleText(p, f, sc);
        expect(t.headline).toBe(v.label);
        expect(contradiction({ verdict: v, checks }, t.summary)).toBe("");
      });

      it("22-A chips agree with the classification check", () => {
        const chips = landChips(C);
        for (const chip of chips.filter((c) => c.status === "adverse"))
          expect(
            C.classification.status === "adverse" ||
              (chip.id === "waqf" && C.waqf.status === "adverse") ||
              (chip.id === "temple" && C.hrce.status === "adverse"),
          ).toBe(true);
        expect(chips.find((c) => c.id === "waqf").status === "adverse").toBe(
          C.waqf.status === "adverse" || C.classification.data.classes.some((c) => c.id === "waqf" && c.hit),
        );
        expect(chips.find((c) => c.id === "temple").status === "adverse").toBe(
          C.hrce.status === "adverse" || C.classification.data.classes.some((c) => c.id === "temple" && c.hit),
        );
        if (C.classification.status === "clear")
          expect(
            chips
              .filter((c) => c.id !== "bhoodan" && c.id !== "waqf" && !(c.id === "temple" && C.hrce.status !== "not_checked"))
              .every((c) => c.status === "clear"),
          ).toBe(true);
        expect(chips.find((c) => c.id === "bhoodan").status).not.toBe("clear");
      });

      it("the rendered page shows the same statuses everywhere", () => {
        const { container } = render(<ReportPage parcel={p} facts={f} now={NOW} />);
        expect(container.querySelector("#rHead").textContent).toBe(v.label);
        expect(container.querySelectorAll("#redFlags .flag").length).toBe(lists.issues.length);
        const rows = [...container.querySelectorAll("#coverage table tr")].slice(1);
        expect(rows.length).toBe(checks.length);
        rows.forEach((r, i) => expect(r.querySelector(".tag").className).toBe(`tag ${STATUS_CLASS[checks[i].status]}`));
        const badges = [...container.querySelectorAll("[data-check]")];
        expect(badges.length).toBeGreaterThanOrEqual(checks.length - 1); // every check has a card badge except EC period
        for (const b of badges) {
          const c = C[b.dataset.check];
          expect(b.className).toBe(`tag ${STATUS_CLASS[c.status]}`);
          expect(b.textContent).toBe(c.badge);
        }
      });
    });
  }

  it("named verdicts on the extreme fixtures", () => {
    const v = (k) => L.score(...all[k]).verdict.id;
    expect(v("everything bad")).toBe("stop");
    expect(v("everything good")).toBe("clear");
    expect(v("no facts, bare plot")).toBe("inconclusive");
    expect(v("EC with open loans, patta match, fmb")).toBe("resolve");
    expect(v("patta land type poramboke (no A-Register)")).toBe("stop");
    expect(v("A-Register natham")).toBe("inconclusive");
    expect(v("EC under 30 years, owner matches")).toBe("inconclusive");
  });

  it("road widening never cites notices that are not loaded", () => {
    const [p] = fixtures["road clear + power crossing"];
    const c = L.byId(L.resolveChecks(p, {})).road;
    expect(c.source).toBe("NH centre lines. Acquisition notices not loaded; corridor model only");
    expect(c.badge).toBe("Corridor model only");
    const loaded = { ...p, road_widening: { ...p.road_widening, sources_checked: ["Gazette acquisition notices loaded: 12 rows"] } };
    expect(L.byId(L.resolveChecks(loaded, {})).road.source).toBe("NH centre lines and gazette acquisition notices");
  });

  it("eCourts: coverage is stated, court cases leave Not covered only once a search exists", () => {
    const court = (f) => L.notCovered(L.resolveChecks(plot(), f)).some((n) => n.coveredBy === "ecourts");
    expect(court({})).toBe(true);
    expect(court(all["eCourts no match in two searches"][1])).toBe(false);
    const c = L.byId(L.resolveChecks(...all["eCourts no match in two searches"], NOW)).ecourts;
    expect(c.status).toBe("clear");
    expect(c.finding).toBe(
      "No case found for Murugan Selvam in Combined Courts, Tambaram, 2021; Murugan Selvam in Combined Courts, Tambaram, 2019",
    );
    expect(c.finding).not.toMatch(/no litigation/i);
    expect(c.checkedAt).toBe("2026-03-01T09:00:00Z");
    const pending = L.byId(L.resolveChecks(...all["eCourts pending, likely the same person"])).ecourts;
    expect(pending).toMatchObject({ status: "adverse", severity: "critical", floor: "HIGH" });
    expect(L.byId(L.resolveChecks(...all["eCourts pending, same name only"])).ecourts.severity).toBe("moderate");
    expect(L.byId(L.resolveChecks(...all["eCourts possible namesake"])).ecourts.status).toBe("confirm");
    expect(L.byId(L.resolveChecks(...all["eCourts no match but cut off"])).ecourts.status).toBe("confirm");
  });

  it("eCourts card lists each search and each case", () => {
    const { container } = render(<ReportPage parcel={plot()} facts={all["eCourts pending, likely the same person"][1]} now={NOW} />);
    const card = [...container.querySelectorAll(".rsec")].find((s) => s.querySelector("h2")?.textContent.includes("Court cases"));
    expect(card.querySelectorAll(".ecs").length).toBe(1);
    for (const t of ["TNCH010012342021", "District Munsif Court, Tambaram", "Murugan Selvam", "2026-04-01", "Likely the same person"])
      expect(card.textContent).toContain(t);
  });

  it("location checks: no data is not checked, railway and defence on the plot are adverse, distances are approximate", () => {
    const st = (k, id) => L.byId(L.resolveChecks(...all[k], NOW))[id];
    expect(st("flood not mapped", "flood_zone").status).toBe("not_checked");
    expect(st("flood not loaded", "flood_zone").status).toBe("not_checked");
    expect(st("flood high", "flood_zone").status).toBe("adverse");
    expect(st("flood moderate", "flood_zone").status).toBe("confirm");
    expect(st("flood low", "flood_zone").status).toBe("clear");
    expect(st("flood high", "flood_zone").checkedAt).toBe("2026-02-20");
    expect(st("railway inside", "railway")).toMatchObject({ status: "adverse", floor: "MEDIUM" });
    expect(st("railway near", "railway").status).toBe("confirm");
    expect(st("railway clear, others not loaded", "railway").status).toBe("clear");
    expect(st("railway clear, others not loaded", "defence").status).toBe("not_checked");
    expect(st("railway inside", "railway").checkedAt).toBe("2026-02-15");
    const D = L.byId(L.resolveChecks(...all["defence inside, quarry inside, aerodrome near"]));
    expect(D.defence.status).toBe("adverse");
    expect(D.quarry.status).toBe("confirm");
    expect(D.aerodrome.status).toBe("confirm");
    expect(D.railway.status).toBe("not_checked");
    expect(st("railway near", "railway").finding).toMatch(/approximate/);
    const { container } = render(<ReportPage parcel={all["railway near"][0]} facts={{}} now={NOW} />);
    const card = [...container.querySelectorAll(".rsec")].find((s) => s.querySelector("h2")?.textContent.includes("Location hazards"));
    expect(card.textContent).toContain("Approximate");
    expect(card.textContent).toContain("dataset 2026-02-15");
    expect(card.textContent).toContain("OpenStreetMap contributors (ODbL)");
  });

  it("EC card shows the parent surveys searched", () => {
    const { container } = render(<ReportPage parcel={plot()} facts={all["EC with parent surveys"][1]} now={NOW} />);
    expect(container.querySelector("#ecParents").textContent).toBe("Searched with parent surveys 123/2, 123");
  });

  it("a newly registered check flows into coverage and leaves the not-covered list once done", () => {
    expect(L.notCovered(L.resolveChecks(plot(), {})).map((n) => n.coveredBy)).toContain("crz");
    L.registerCheck({
      id: "crz",
      label: "Coastal Regulation Zone",
      record: "map",
      source: "CZMP maps",
      resolve: () => ({ status: "confirm", severity: "minor", finding: "Within 500 m of the high tide line", badge: "Nearby" }),
    });
    const checks = L.resolveChecks(plot(), {}, NOW);
    expect(L.notCovered(checks).map((n) => n.coveredBy)).not.toContain("crz");
    expect(checks.at(-1)).toMatchObject({ id: "crz", status: "confirm", checkedAt: NOW.toISOString() });
    expect(L.redFlags(checks).map((c) => c.id)).toContain("crz");
    expect(() => L.registerCheck({ id: "crz", resolve: () => ({}) })).toThrow(/duplicate/);
  });

  it("HR&CE leaves Not covered once searched and temple listing triggers critical stop", () => {
    const hasHrceGap = (f) => L.notCovered(L.resolveChecks(plot(), f)).some((n) => n.coveredBy === "hrce");
    expect(hasHrceGap({})).toBe(true);
    expect(hasHrceGap(all["HR&CE clear"][1])).toBe(false);
    const sc = L.score(plot(), all["HR&CE temple land listed"][1]);
    expect(sc.verdict.id).toBe("stop");
    expect(sc.hardStops.map((h) => h.id)).toContain("hrce");
  });
});
