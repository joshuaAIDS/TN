// Plot panel map checks: the status tone of each result (green clear, red adverse, amber confirm, grey not checked)
// and the wording of the flood, railway, aerodrome, quarry and defence land checks.
import { render, cleanup } from "@testing-library/react";
import {
  waterCheck,
  gwCheck,
  powerCheck,
  burialCheck,
  nearbyCheck,
  tasmacCheck,
  rwCheck,
  floodCheck,
  railwayCheck,
  aerodromeCheck,
  quarryCheck,
  defenceCheck,
} from "./checks.jsx";

afterEach(cleanup);

const text = (c) => render(<div>{c.body}</div>).container.textContent;
const OSM = "OpenStreetMap contributors (ODbL) – southern-zone-latest.osm.pbf (2026-11-01)";
const zone = (status, extra = {}) => ({
  status,
  inside: [],
  near: [],
  nearest: null,
  near_m: 30,
  look_m: 500,
  source: OSM,
  dataset_date: "2026-11-01",
  approximate: true,
  ...extra,
});
const flood = (status, extra = {}) => ({
  status,
  zone: status,
  zones: [],
  mapped_pct: 100,
  source: "Chennai Flood Hazard Zones Map",
  licence: "Other (Public Domain)",
  dataset_date: "2025-11-25",
  ...extra,
});

describe("flood hazard", () => {
  it("high is adverse, moderate confirm, low clear", () => {
    expect(floodCheck(flood("high")).tone).toBe("bad");
    expect(floodCheck(flood("moderate")).tone).toBe("warn");
    expect(floodCheck(flood("low")).tone).toBe("good");
  });
  it("outside the map is not mapped, never clear", () => {
    const c = floodCheck(flood("not_mapped", { zone: null, mapped_pct: 0 }));
    expect(c.tone).toBe("na");
    expect(text(c)).toContain("not mapped here");
  });
  it("lists zone shares, the unmapped part, the source and the dataset date", () => {
    const c = floodCheck(
      flood("high", {
        zones: [
          { zone: "high", pct: 40, overlap_m2: 400 },
          { zone: "low", pct: 30, overlap_m2: 300 },
        ],
        mapped_pct: 70,
      }),
    );
    const t = text(c);
    expect(t).toContain("In a high flood hazard zone");
    expect(t).toContain("High hazard: 40% of the plot");
    expect(t).toContain("Low hazard: 30% of the plot");
    expect(t).toContain("30% of the plot is outside the mapped area");
    expect(t).toContain("Chennai Flood Hazard Zones Map, dataset of 2025-11-25");
  });
  it("not loaded is grey", () => expect(floodCheck({ status: "not_loaded" }).tone).toBe("na"));
  it("absent is not shown", () => expect(floodCheck(undefined)).toBeNull());
});

describe("railway", () => {
  it("within 30 m asks to confirm the railway boundary on site", () => {
    const c = railwayCheck(zone("near", { near: [{ name: "", kind: "railway line", distance_m: 20 }] }));
    expect(c.tone).toBe("warn");
    const t = text(c);
    expect(t).toContain("Railway track within 30 m");
    expect(t).toContain("railway line: 20 m away");
    expect(t).toContain("confirm it on site");
    expect(t).toContain("Approximate, from " + OSM);
  });
  it("a track over the plot is adverse", () => {
    const c = railwayCheck(zone("inside", { inside: [{ name: "MRTS", kind: "railway line", length_m: 80 }] }));
    expect(c.tone).toBe("bad");
    expect(text(c)).toContain("about 80 m of track over the plot");
  });
  it("clear shows the nearest mapped track", () => {
    const c = railwayCheck(zone("clear", { nearest: { name: "", kind: "metro line", distance_m: 140 } }));
    expect(c.tone).toBe("good");
    expect(text(c)).toContain("Nearest mapped: metro line, 140 m away");
  });
  it("adds the dataset date when the source does not carry it", () => {
    const c = railwayCheck(zone("clear", { source: "OSM extract" }));
    expect(text(c)).toContain("OSM extract, 2026-11-01");
  });
  it("not loaded is grey", () => expect(railwayCheck({ status: "not_loaded" }).tone).toBe("na"));
});

describe("aerodrome, quarry, defence land", () => {
  it("aerodrome within 20 km points to the AAI height check", () => {
    const c = aerodromeCheck(
      zone("near", { near_m: 20000, near: [{ name: "Chennai Airport", kind: "airport", distance_m: 14950 }] }),
    );
    expect(c.tone).toBe("warn");
    const t = text(c);
    expect(t).toContain("Aerodrome within 20 km");
    expect(t).toContain("Chennai Airport (airport): 14.95 km away");
    expect(t).toContain("NOCAS");
  });
  it("quarry overlap is adverse with its area", () => {
    const c = quarryCheck(
      zone("inside", { near_m: 500, inside: [{ name: "", kind: "quarry", overlap_m2: 5000, pct: 50 }] }),
    );
    expect(c.tone).toBe("bad");
    expect(text(c)).toContain("(50%) of the plot");
  });
  it("defence land within 100 m needs confirmation", () => {
    const c = defenceCheck(zone("near", { near_m: 100, near: [{ name: "", kind: "defence land", distance_m: 0 }] }));
    expect(c.tone).toBe("warn");
    expect(text(c)).toContain("defence land: touches the plot");
  });
  it("clear is green", () => expect(quarryCheck(zone("clear", { near_m: 500 })).tone).toBe("good"));
});

describe("existing checks use the same tones", () => {
  it("adverse", () => {
    expect(waterCheck({ status: "inside", inside: [{ kind: "tank", overlap_m2: 10, pct: 5 }], source: "W" }).tone).toBe(
      "bad",
    );
    expect(powerCheck({ status: "corridor", corridor: [], source: "P" }).tone).toBe("bad");
    expect(burialCheck({ status: "inside", inside: [], source: "B" }).tone).toBe("bad");
    expect(rwCheck({ status: "notified", notices: [] }).tone).toBe("bad");
  });
  it("confirm", () => {
    expect(burialCheck({ status: "near", near: [], near_m: 100, source: "B" }).tone).toBe("warn");
    expect(rwCheck({ status: "corridor", corridor: [], method: "" }).tone).toBe("warn");
    expect(nearbyCheck({ status: "ok", places: {}, warnings: [{ label: "Landfill", m: 300 }] }).tone).toBe("warn");
  });
  it("clear", () => {
    expect(waterCheck({ status: "clear", source: "W" }).tone).toBe("good");
    expect(powerCheck({ status: "clear", look_m: 100, source: "P" }).tone).toBe("good");
    expect(rwCheck({ status: "clear", sources_checked: [] }).tone).toBe("good");
  });
  it("not checked", () => {
    for (const check of [waterCheck, powerCheck, burialCheck, nearbyCheck, gwCheck, tasmacCheck])
      expect(check({ status: "not_loaded" }).tone).toBe("na");
    expect(gwCheck({ status: "none_near", note: "No well" }).tone).toBe("na");
  });
});
