// The TASMAC and groundwater bodies (markup as legacy, text as snapshot).
import { render, cleanup } from "@testing-library/react";
import { TasmacBody, GwBody } from "../bodies.jsx";
import { L, same } from "./legacyKit.js";

afterEach(cleanup);

describe("TasmacBody", () => {
  const shop = { no: "1234", taluk: "Tal", direction: "NE", distance_m: 850, conf: "ok" };
  const T = {
    status: "ok",
    look_m: 5000,
    source: "TASMAC list",
    note: "Straight line.",
    nearest: { ...shop, address: "Main Rd <1>" },
    nearby: [
      { ...shop, address: "Main Rd <1>" },
      { ...shop, no: "2", mall: true, distance_m: 1250, conf: "warn" },
      { ...shop, no: "3", on_plot: true, conf: "ok" },
    ],
    within: { 500: 0, 1000: 1, 2000: 2, 5000: 3 },
    other: { within_1000: 1 },
    unlocated_trading_in_district: 2,
    uncertain: 1,
    uncertain_m: 2000,
  };
  const cases = {
    undefinedP: {},
    notLoaded: { tasmac: { status: "not_loaded" } },
    full: { tasmac: T },
    doubt: { tasmac: { ...T, nearest: { ...T.nearest, conf: "warn", warn: ["near a boundary", "geocoded"] }, uncertain: 3, other: { within_1000: 2 }, unlocated_trading_in_district: 1 } },
    noneNear: { tasmac: { ...T, nearest: null, nearby: [], other: { within_1000: 0 }, unlocated_trading_in_district: 0, uncertain: 0 } },
  };
  for (const [name, p] of Object.entries(cases)) it(name, () => same(L.tasmacBody(p), <TasmacBody p={p} />));
  it("texts", () => {
    const { container } = render(<TasmacBody p={cases.full} />);
    expect(container.textContent).toContain("850 m NE");
    expect(container.textContent).toContain("Shop 1234 · Tal taluk");
    expect(container.textContent).toContain("Next nearest (2)");
    expect(container.textContent).toContain("position in doubt");
    expect(container.textContent).toContain("1 closed, not-trading or unconfirmed shop within 1 km");
  });
});

describe("GwBody", () => {
  const G = {
    status: "ok",
    avg_depth_m: 12.5,
    band: "moderate",
    source: "CGWB",
    wells: [
      { distance_km: 2.1, depth_m: 11, date: "2024-01", change_m: 1.5, change_note: "since last year" },
      { distance_km: 3.2, depth_m: 14, change_m: -0.4, change_note: "since last year" },
      { distance_km: 4, depth_m: 9, change_m: null },
    ],
  };
  const cases = {
    undefinedP: {},
    notLoaded: { groundwater: { status: "not_loaded" } },
    noWell: { groundwater: { status: "none", note: "No well within 10 km" } },
    noWellNoNote: { groundwater: { status: "none" } },
    ok: { groundwater: G },
  };
  for (const [name, p] of Object.entries(cases)) it(name, () => same(L.gwBody(p), <GwBody p={p} />));
});
