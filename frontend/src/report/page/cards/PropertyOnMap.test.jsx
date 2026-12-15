import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { PropertyOnMap } from "./PropertyOnMap.jsx";

const p = {
  survey_no: "369",
  subdiv: "2",
  village: "Vilathuppatti",
  taluk: "Iluppur",
  district: "Pudukkottai",
  lgd: "639259",
  area_sqm: 1000,
  centroid: [10.5, 78.7],
  neighbours: ["112", "368", "370"],
  boundaries: { north: [], east: ["368"], south: ["370"], west: ["112"] },
};
const c = { status: "clear" };
const rowText = (label) => {
  const k = [...document.querySelectorAll("*")].find((el) => el.children.length === 0 && el.textContent === label);
  return k?.nextElementSibling?.textContent;
};

describe("<PropertyOnMap>", () => {
  afterEach(cleanup);

  it("lists the four boundaries", () => {
    render(<PropertyOnMap p={p} f={{}} c={c} />);
    expect(rowText("North boundary")).toBe("–");
    expect(rowText("East boundary")).toBe("S.No. 368");
    expect(rowText("West boundary")).toBe("S.No. 112");
  });

  it("shows the survey the records were fetched for next to the map value", () => {
    render(<PropertyOnMap p={p} f={{ subdiv_used: "2B" }} c={c} />);
    expect(rowText("Survey number")).toBe("369/2B (records; the map shows 369/2)");
  });

  it("falls back to one neighbour row for plots without sides", () => {
    render(<PropertyOnMap p={{ ...p, boundaries: undefined }} f={{}} c={c} />);
    expect(rowText("Neighbouring surveys")).toBe("112, 368, 370");
    expect(rowText("Survey number")).toBe("369/2");
  });
});
