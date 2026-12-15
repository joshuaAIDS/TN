import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

vi.mock("../report/openReport.js", () => ({ openReport: vi.fn() }));
vi.mock("../map/navigation.js", () => ({ goTo: vi.fn(async () => null) }));
const { useStore } = await import("../store/useStore.js");
const { goTo } = await import("../map/navigation.js");
const { default: PlotPanel, plotChecks } = await import("./PlotPanel.jsx");
const { areaText } = await import("./PlotDetails.jsx");

const parcel = {
  id: 1,
  district: "Pudukkottai",
  taluk: "Illupur",
  village: "Vilathuppatti",
  lgd: "V1",
  survey_no: "148",
  subdiv: "",
  centroid: [10.5, 78.6],
  area_sqm: 4046.86,
  neighbours: ["147", "149"],
  road_widening: { status: "notified", notices: [] },
  water: { status: "clear", source: "W" },
};

describe("<PlotPanel>", () => {
  beforeEach(() => {
    cleanup();
    useStore.setState({ parcel, pin: { lng: 78.6, lat: 10.5 }, facts: {}, dialog: null });
  });

  it("every tile is a button, and a check tile prints its status next to the colour", () => {
    render(<PlotPanel />);
    const rw = document.getElementById("actRW");
    expect(rw.tagName).toBe("BUTTON");
    expect(rw.className).toContain("bad");
    expect(rw.textContent).toContain("Adverse");
    expect(document.getElementById("actWater").textContent).toContain("Clear");
    const power = document.getElementById("actPower");
    expect(power.disabled).toBe(true);
    expect(power.textContent).not.toMatch(/Clear|Adverse|Confirm|Not checked/);
  });

  it("record tiles open their dialog and show what is known", () => {
    useStore.setState({ facts: { 1: { loans: { open_loans: 2 }, waqf: { status: "waqf" } } } });
    render(<PlotPanel />);
    expect(document.getElementById("actLoan").textContent).toContain("2 open loans");
    expect(document.getElementById("actLoan").className).toContain("bad");
    expect(document.getElementById("actWaqf").textContent).toBe("Waqf land");
    fireEvent.click(document.getElementById("actPatta"));
    expect(useStore.getState().dialog).toMatchObject({ kind: "eservices", props: { kind: "patta" } });
  });

  it("adjoining surveys and the close control are buttons", () => {
    render(<PlotPanel />);
    fireEvent.click(screen.getByRole("button", { name: "149" }));
    expect(goTo).toHaveBeenCalledWith("V1", "149");
    fireEvent.click(screen.getByRole("button", { name: "Close the plot panel" }));
    expect(useStore.getState().parcel).toBeNull();
  });

  it("adjoining surveys are grouped by side when the map server gives sides", () => {
    useStore.setState({
      parcel: { ...parcel, boundaries: { north: ["147"], east: [], south: ["149", "150"], west: [] } },
    });
    render(<PlotPanel />);
    const side = (label) => [...document.querySelectorAll(".sides dt")].find((d) => d.textContent === label).nextSibling;
    expect(side("North").textContent).toBe("147");
    expect(side("East").textContent).toBe("—");
    expect(side("South").textContent).toBe("149150");
    fireEvent.click(screen.getByRole("button", { name: "150" }));
    expect(goTo).toHaveBeenCalledWith("V1", "150");
  });

  it("area in square metres, acres, cents and hectares", () => {
    expect(areaText(4046.86)).toBe("4,047 m² · 1.00 acres · 100.0 cents · 0.40 ha");
  });

  it("only the checks the plot has data for are built", () => {
    const c = plotChecks(parcel);
    expect(c.rw.tone).toBe("bad");
    expect(c.power).toBeNull();
  });
});
