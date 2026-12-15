// The map-layer bodies: water, nearby, nuisance, facilities, power, burial (markup as legacy, text as snapshot).
import { render, cleanup } from "@testing-library/react";
import { WaterBody, NearbyBody, NuisanceBody, FacilitiesBody, PowerBody, BurialBody } from "../bodies.jsx";
import { L, same, plotBase, noGeom } from "./legacyKit.js";

afterEach(cleanup);

describe("WaterBody", () => {
  const cases = {
    undefinedOnMap: [plotBase],
    notLoadedOffMap: [{ ...noGeom, water: { status: "not_loaded" } }],
    inside: [
      {
        ...plotBase,
        water: {
          status: "inside",
          near_m: 100,
          inside: [{ name: "Big Lake", kind: "lake", overlap_m2: 12345.6, pct: 55 }],
          near: [{ kind: "tank", distance_m: 40 }],
          nearest: { name: "Big Lake", kind: "lake", distance_m: 0 },
          source: "OSM <water>",
        },
      },
    ],
    smallOverlap: [
      {
        ...plotBase,
        water: { status: "inside", near_m: 100, inside: [{ kind: "pond", overlap_m2: 20, pct: 2 }], near: [], source: "S" },
      },
    ],
    clear: [{ ...plotBase, water: { status: "clear", near_m: 100, inside: [], near: [], nearest: null, source: "S" } }],
  };
  for (const [name, [p]] of Object.entries(cases)) it(name, () => same(L.waterBody(p), <WaterBody p={p} />));
});

describe("NearbyBody / NuisanceBody", () => {
  const nearby = {
    status: "ok",
    source: "OpenStreetMap",
    places: {
      school: { label: "School", items: [{ km: 0.35, name: "GHSS" }, { km: 1.24 }] },
      hospital: { label: "Hospital", items: [{ km: 2.5, name: "City <Hosp>" }] },
      landfill: { label: "Landfill", items: [{ km: 0.8, name: "Dump" }] },
      industrial: { label: "Industrial area", items: [{ km: 1.9 }] },
      college: { label: "College", items: [{ km: 1.2, name: "Eng College" }] },
    },
    warnings: [
      { label: "Landfill", inside: false, m: 800, cat: "landfill" },
      { label: "Quarry", inside: true, m: 0, cat: "quarry" },
    ],
  };
  const cases = {
    undefinedP: {},
    notLoaded: { nearby: { status: "not_loaded" } },
    ok: { nearby },
    emptyPlaces: { nearby: { status: "ok", source: "OSM", places: {} } },
  };
  for (const [name, p] of Object.entries(cases)) {
    it(`nearby ${name}`, () => same(L.nearbyBody(p), <NearbyBody p={p} />));
    it(`nuisance ${name}`, () => same(L.nuisanceBody(p), <NuisanceBody p={p} />));
  }
  it("nuisance texts", () => {
    const { container } = render(<NuisanceBody p={cases.ok} />);
    expect(container.querySelector(".alert.bad b").textContent).toBe("Landfill 800 m away; Quarry touches the plot.");
    expect(container.textContent).toContain("Nearest landfill / dump yard");
    const e = render(<NuisanceBody p={cases.emptyPlaces} />).container;
    expect(e.textContent).toContain("None within 3 km");
    expect(e.textContent).toContain("None within 2 km");
  });
});

describe("FacilitiesBody", () => {
  const f = {
    tngis: {
      when: "2025-01-02",
      facilities: {
        "Police Station": [{ name: "PS 1", km: "2.1" }],
        "Primary Health Centre": [{ name: "PHC", km: "1.0" }, { name: "PHC 2", km: "3.0" }],
        "High School": [{ name: "HS", km: "0.5" }, { name: "HS2", km: "0.9" }],
        Hospital: [{ name: "GH", km: "4" }],
        "Post Office": [],
      },
    },
  };
  const withCol = { nearby: { places: { college: { items: [{ km: 1.234, name: "Eng College" }, { km: 2 }] } } } };
  it("not checked", () => same(L.facilitiesBody({}, {}), <FacilitiesBody f={{}} p={{}} />));
  it("sorted, with empty categories", () => same(L.facilitiesBody(f, {}), <FacilitiesBody f={f} p={{}} />));
  it("adds OSM colleges after schools", () => {
    // The legacy escaped this <small> into literal text; the component renders it.
    const legacy = L.facilitiesBody(f, withCol).replace(
      "&lt;small&gt;(OpenStreetMap)&lt;/small&gt;",
      "<small>(OpenStreetMap)</small>",
    );
    expect(legacy).toContain("<small>(OpenStreetMap)</small>");
    const c = same(legacy, <FacilitiesBody f={f} p={withCol} />);
    const keys = [...c.querySelectorAll("dt")].map((d) => d.textContent);
    expect(keys[0]).toBe("High School");
    expect(keys[1]).toBe("Colleges / universities (OpenStreetMap)");
    expect(c.textContent).toContain("(name not mapped) · 2 km");
  });
  it("only empty categories", () => {
    const g = { tngis: { facilities: { A: [] } } };
    same(L.facilitiesBody(g, undefined), <FacilitiesBody f={g} />);
  });
});

describe("PowerBody / BurialBody", () => {
  const power = {
    status: "crosses",
    look_m: 200,
    source: "OSM power",
    towers_on_plot: 2,
    crosses: [{ kv: 110, kind: "line", name: "Line A", length_m: 150 }, { kind: "cable", length_m: 20 }],
    corridor: [{ kv: 33, kind: "line", distance_m: 12, corridor_m: 15 }],
    near: [{ kind: "minor line", name: "N", distance_m: 90 }],
  };
  const powerClear = { status: "clear", look_m: 200, source: "OSM", crosses: [], corridor: [], near: [] };
  const burial = {
    status: "inside",
    near_m: 100,
    source: "OSM",
    inside: [{ name: "Ground", kind: "cemetery", overlap_m2: 1500, pct: 4 }],
    near: [{ kind: "crematorium", distance_m: 0 }, { name: "Other", kind: "cemetery", distance_m: 55 }],
  };
  const pc = {
    undefinedOnMap: [plotBase],
    notLoadedOffMap: [{ ...noGeom, power: { status: "not_loaded" } }],
    crosses: [{ ...plotBase, power }],
    clear: [{ ...plotBase, power: powerClear }],
  };
  for (const [name, [p]] of Object.entries(pc)) it(`power ${name}`, () => same(L.powerBody(p), <PowerBody p={p} />));
  const bc = {
    undefinedP: [{}],
    notLoaded: [{ burial: { status: "not_loaded" } }],
    inside: [{ burial }],
    clear: [{ burial: { status: "clear", near_m: 100, source: "S", inside: [], near: [] } }],
  };
  for (const [name, [p]] of Object.entries(bc)) it(`burial ${name}`, () => same(L.burialBody(p), <BurialBody p={p} />));
});
