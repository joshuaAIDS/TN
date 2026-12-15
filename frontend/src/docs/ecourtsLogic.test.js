import { describe, expect, it } from "vitest";
import { MAX_SEARCHES, ecourtsFact, ecourtsStatus, partyCandidates, searchLabel, startBody } from "./ecourtsLogic.js";
import { ecourtsTile } from "./tiles.js";

const search = (over = {}) => ({
  source: "eCourts Services",
  source_url: "https://services.ecourts.gov.in/ecourtindia_v6/?p=casestatus/index",
  fetched_at: "2026-11-27T10:00:00+00:00",
  complex: "Combined Courts, Thirumayam",
  complex_value: "1100023@13,23,31@N",
  party_name: "Ramasamy",
  year: "2019",
  case_status: "Pending",
  verdict: "no_match",
  cases: [],
  ...over,
});

describe("partyCandidates", () => {
  it("takes Patta owners with fathers from the table, then EC transfer parties, without lenders or repeats", () => {
    const F = {
      patta: {
        fields: { "Owner(s)": "IGNORED WHEN THE TABLE HAS NAMES" },
        rows: [
          ["Patta No", "12"],
          ["Owner name", "Father / Husband name"],
          ["1. R. Ramasamy", "Rajendran"],
          ["Lakshmi", "Ramasamy"],
          ["Survey", "Sub-div", "Extent"],
        ],
      },
      loans: {
        entries: [
          {
            doc_no: "12/2015",
            kind: "sale",
            executant: "K. Muthu",
            claimant: "R. Ramasamy; Lakshmi",
          },
          {
            doc_no: "40/2018",
            kind: "loan",
            executant: "R. Ramasamy",
            claimant: "Indian Bank",
          },
        ],
      },
    };
    expect(partyCandidates(F)).toEqual([
      { name: "R. Ramasamy", father: "Rajendran", source: "Patta owner" },
      { name: "Lakshmi", father: "Ramasamy", source: "Patta owner" },
      { name: "K. Muthu", father: "", source: "EC executant, doc 12/2015" },
    ]);
  });

  it("falls back to the Owner(s) field and copes with no facts", () => {
    expect(
      partyCandidates({
        patta: { fields: { "Owner(s)": "ராமசாமி; Muthu" } },
      }).map((p) => p.name),
    ).toEqual(["ராமசாமி", "Muthu"]);
    expect(partyCandidates({})).toEqual([]);
    expect(partyCandidates(undefined)).toEqual([]);
  });
});

describe("ecourtsFact", () => {
  it("keeps the newest first, replaces a repeated search and carries the fetch time and source", () => {
    const a = ecourtsFact(undefined, search());
    const b = ecourtsFact(a, search({ year: "2020", fetched_at: "2026-11-27T10:05:00+00:00" }));
    const c = ecourtsFact(
      b,
      search({
        verdict: "pending_case",
        fetched_at: "2026-11-27T10:09:00+00:00",
      }),
    );
    expect(c.searches.map((s) => [s.year, s.verdict])).toEqual([
      ["2019", "pending_case"],
      ["2020", "no_match"],
    ]);
    expect(c.fetchedAt).toBe("2026-11-27T10:09:00+00:00");
    expect(c.source_url).toMatch(/^https:\/\/services\.ecourts\.gov\.in\//);
  });

  it("is bounded", () => {
    let f;
    for (let y = 1990; y < 1990 + MAX_SEARCHES + 5; y++) f = ecourtsFact(f, search({ year: String(y) }));
    expect(f.searches).toHaveLength(MAX_SEARCHES);
    expect(f.searches[0].year).toBe(String(1990 + MAX_SEARCHES + 4));
  });
});

describe("ecourtsStatus and tile", () => {
  const fact = (...verdicts) => ({
    searches: verdicts.map((verdict) => search({ verdict })),
  });

  it("not searched is its own state, never clear", () => {
    expect(ecourtsStatus(undefined)).toBe("not_searched");
    expect(ecourtsTile({})).toEqual({ tone: "", text: "Court cases (eCourts)" });
  });

  it("pending beats possible beats no match", () => {
    expect(ecourtsStatus(fact("no_match", "possible_match", "pending_case"))).toBe("pending_case");
    expect(ecourtsStatus(fact("no_match", "possible_match"))).toBe("possible_match");
    expect(ecourtsStatus(fact("no_match"))).toBe("no_match");
    expect(ecourtsTile({ ecourts: fact("pending_case") })).toEqual({
      tone: "bad",
      text: "Pending case found",
    });
    expect(ecourtsTile({ ecourts: fact("possible_match") })).toEqual({
      tone: "warn",
      text: "Court case: confirm",
    });
    expect(ecourtsTile({ ecourts: fact("no_match") })).toEqual({
      tone: "good",
      text: "No matching case",
    });
  });
});

it("labels and request body", () => {
  expect(searchLabel(search())).toBe("Combined Courts, Thirumayam · Ramasamy · 2019 · Pending");
  expect(startBody({ district: "Pudukkottai", taluk: "Thirumayam" }, [])).toEqual({
    district: "Pudukkottai",
    taluk: "Thirumayam",
    parties: [],
  });
});
