// Plot shape and facing: words, the plot panel box, the report body (with the road-side picker) and the AI facts.
import { render, cleanup, fireEvent } from "@testing-library/react";
import { shapeCheck } from "../panel/checks.jsx";
import { ShapeBody } from "./bodies.jsx";
import { FACING, defaultFront, shapeNotes, shapeSummary, sidesText } from "./logic/vastu.js";
import * as L from "./logic.js";

afterEach(cleanup);

const side = (faces, length_m, open_m = 0, bearing = 0) => ({ faces, length_m, open_m, bearing });
const rect = {
  status: "ok",
  label: "Rectangle",
  length_m: 31.4,
  width_m: 13.5,
  aspect: 2.33,
  rect_share: 0.98,
  corners: 4,
  tilt_deg: 20.5,
  sides: [side("E", 31.4), side("S", 13.5), side("W", 31.4), side("N", 13.5, 13)],
  open_sides: ["N"],
  likely_front: "N",
};
const boxed = { ...rect, label: "Square", length_m: 20, width_m: 20, aspect: 1, tilt_deg: 0, likely_front: null, open_sides: [],
  sides: [side("N", 20), side("E", 20), side("S", 20), side("W", 20)] };
const $ = (s) => document.querySelector(s);

describe("shape words", () => {
  it("summary, sides and tilt", () => {
    expect(shapeSummary(rect)).toBe("Rectangle, about 31 m × 14 m");
    expect(sidesText(rect)).toBe("Sides face E, S, W and N (21° off north)");
    expect(sidesText(boxed)).toBe("Sides face N, E, S and W");
  });
  it("traditional notes on the shape", () => {
    expect(shapeNotes(rect).join(" ")).toMatch(/Long and narrow \(2\.3 : 1\)/);
    expect(shapeNotes(rect).join(" ")).toMatch(/corners face north/);
    expect(shapeNotes(boxed)).toEqual(["Square: traditionally the most preferred shape."]);
    expect(shapeNotes({ ...boxed, label: "Irregular", corners: 9 })[0]).toMatch(/Irregular \(9 corners\)/);
    expect(shapeNotes({ ...boxed, label: "Nearly rectangular" })[0]).toMatch(/north-east extension/);
  });
  it("every compass direction has a reading", () => {
    expect(Object.keys(FACING).sort()).toEqual(["E", "N", "NE", "NW", "S", "SE", "SW", "W"]);
    expect(Object.values(FACING).every((f) => /traditionally/.test(f.text))).toBe(true);
  });
  it("default front: the likely road side, else the north-most side", () => {
    expect(defaultFront(rect)).toBe("N");
    expect(defaultFront(boxed)).toBe("N");
    expect(defaultFront({ ...boxed, sides: [side("NE", 1), side("SE", 1)] })).toBe("NE");
  });
});

describe("plot panel box", () => {
  it("names the likely road side when one side is open", () => {
    render(<div>{shapeCheck(rect).body}</div>);
    const t = document.body.textContent;
    expect(t).toContain("Plot shape: Rectangle, about 31 m × 14 m");
    expect(t).toContain("Likely road side: North (no survey adjoins it). North-facing: traditionally favoured.");
    expect(t).toContain("not a legal or engineering check");
  });
  it("asks to pick the road side when every side touches a survey", () => {
    render(<div>{shapeCheck(boxed).body}</div>);
    expect(document.body.textContent).toContain("pick it in the land report");
  });
  it("nothing without a shape", () => {
    expect(shapeCheck(undefined)).toBeNull();
    expect(shapeCheck({ status: "no_shape" })).toBeNull();
  });
});

describe("report body", () => {
  it("starts on the likely road side and follows the picker", () => {
    render(<ShapeBody p={{ shape: rect }} />);
    expect($("#shapeFront").value).toBe("N");
    expect($("#shapeFront option[value='N']").textContent).toContain("likely");
    expect($(".shape-notes li").textContent).toBe(FACING.N.text);
    expect(document.body.textContent).toContain("N 14 m (no survey adjoins)");
    fireEvent.change($("#shapeFront"), { target: { value: "S" } });
    expect($(".shape-notes li").textContent).toBe(FACING.S.text);
    expect($(".shape-notes li").dataset.tone).toBe("low");
  });
  it("not measured", () => {
    render(<ShapeBody p={{}} />);
    expect(document.body.textContent).toMatch(/could not be measured/);
  });
});

it("the AI facts carry the shape", () => {
  const p = { shape: rect, survey_no: "1", village: "V", district: "D", taluk: "T", area_sqm: 400, centroid: [13, 80] };
  const facts = L.summaryRequest(p, {}, L.score(p, {})).facts;
  expect(facts.plot_shape).toMatchObject({ shape: "Rectangle", likely_road_side: "N", sides_face: ["E", "S", "W", "N"] });
  expect(L.summaryRequest({ ...p, shape: undefined }, {}, L.score(p, {})).facts.plot_shape).toEqual({ status: "not measured" });
});
