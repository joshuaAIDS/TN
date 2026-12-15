// Soil type: plot panel box, report body, check rule, AI facts and the plain-language summary.
import { render, cleanup } from "@testing-library/react";
import { soilCheck } from "../panel/checks.jsx";
import { SoilBody } from "./bodies.jsx";
import { BUILTIN_CHECKS as CHECKS } from "./logic/checkDefs.js";
import { soilAway, soilName } from "./logic/soilText.js";
import * as L from "./logic.js";
import { TONE } from "../lib/status.js";

afterEach(cleanup);

const black = {
  status: "ok",
  group: "Vertisols",
  common: "Black cotton soil",
  tamil: "கரிசல் மண்",
  risk: "high",
  note: "Clay that swells when wet and shrinks when dry.",
  texture: "Clay",
  clay_pct: 45,
  sand_pct: 25,
  silt_pct: 30,
  depth: "30–60 cm",
  distance_m: 0,
  source: "ISRIC SoilGrids 2.0 (CC BY 4.0), 250 m grid",
};
const red = { ...black, group: "Luvisols", common: "Red soil", tamil: "செம்மண்", risk: "low", note: "Usually firm.", texture: "Sandy clay loam", distance_m: 1350 };
const soilDef = CHECKS.find((c) => c.id === "soil");

describe("soil words", () => {
  it("names the soil in English, Tamil and the soil group", () => {
    expect(soilName(black)).toBe("Black cotton soil (கரிசல் மண், Vertisols)");
    expect(soilName({ ...black, tamil: "" })).toBe("Black cotton soil (Vertisols)");
  });
  it("says how far away the estimate is only when it is off the plot", () => {
    expect(soilAway(black)).toBe("");
    expect(soilAway(red)).toBe(" for the nearest open ground, 1.4 km away");
    expect(soilAway({ ...red, distance_m: 500 })).toBe(" for the nearest open ground, 500 m away");
  });
});

describe("plot panel box", () => {
  it("is amber for risky soil and green for usual soil", () => {
    expect(soilCheck(black).tone).toBe(TONE.confirm);
    expect(soilCheck(red).tone).toBe(TONE.clear);
    expect(soilCheck({ ...red, risk: "medium" }).tone).toBe(TONE.confirm);
  });
  it("shows the texture, the meaning and that it is not a soil test", () => {
    render(<div>{soilCheck(black).body}</div>);
    const t = document.body.textContent;
    expect(t).toContain("Soil: Black cotton soil (கரிசல் மண், Vertisols)");
    expect(t).toContain("Clay at 30–60 cm: clay 45%, sand 25%, silt 30%");
    expect(t).toContain("swells when wet");
    expect(t).toContain("not a soil test");
  });
  it("not loaded and no estimate", () => {
    expect(soilCheck(undefined)).toBeNull();
    render(<div>{soilCheck({ status: "not_loaded" }).body}</div>);
    expect(document.body.textContent).toContain("build_soil.py");
    cleanup();
    render(<div>{soilCheck({ status: "no_data", note: "No estimate here." }).body}</div>);
    expect(document.body.textContent).toContain("No estimate here.");
  });
});

describe("report body", () => {
  it("lists soil, texture, building risk and the source", () => {
    render(<SoilBody p={{ soil: red }} />);
    const t = document.body.textContent;
    expect(t).toContain("Red soil (செம்மண், Luvisols)");
    expect(t).toContain("Sandy clay loam");
    expect(t).toContain("Usual");
    expect(t).toContain("for the nearest open ground, 1.4 km away");
  });
  it("says when it was not checked", () => {
    render(<SoilBody p={{}} />);
    expect(document.body.textContent).toMatch(/not available/i);
  });
});

describe("check rule", () => {
  it("high-risk soil asks for a soil test", () => {
    const r = soilDef.resolve({ soil: black }, {});
    expect(r.status).toBe("confirm");
    expect(r.badge).toBe("Soil test");
    expect(r.action).toMatch(/soil test/);
  });
  it("usual soil is clear; missing data is not checked", () => {
    expect(soilDef.resolve({ soil: red }, {}).status).toBe("clear");
    expect(soilDef.resolve({}, {}).status).toBe("not_checked");
  });
});

describe("summary and AI facts", () => {
  const p = { soil: black, survey_no: "1", village: "V", district: "D", taluk: "T", area_sqm: 100, centroid: [13, 80] };
  it("the AI facts carry the soil estimate", () => {
    const facts = L.summaryRequest(p, {}, L.score(p, {})).facts;
    expect(facts.soil).toMatchObject({ group: "Vertisols", risk_for_building: "high", clay_pct: 45 });
    expect(L.summaryRequest({ ...p, soil: undefined }, {}, L.score(p, {})).facts.soil).toEqual({ status: "not checked" });
  });
  it("the summary mentions the soil and lists a soil test to do", () => {
    const t = L.ruleText(p, {}, L.score(p, {}));
    expect(JSON.stringify(t)).toContain("black cotton soil (Vertisols)");
    expect(JSON.stringify(t)).toContain("get a soil test before building");
  });
});
