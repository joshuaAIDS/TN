import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act, waitFor } from "@testing-library/react";

vi.mock("../lib/dataSource.js", async (orig) => ({
  ...(await orig()),
  DS: { meta: vi.fn(async () => ({ parcels: 123456, villages: 210, districts: [{ name: "A" }, { name: "B" }] })) },
}));
// the map page's parts are stand-ins: this tests the page switch, not the map
vi.mock("../map/MapView.jsx", () => ({ default: () => <div id="map" /> }));
vi.mock("../panel/PlotPanel.jsx", () => ({ default: () => null }));
vi.mock("../components/ToolsPanel.jsx", () => ({ default: () => null }));
vi.mock("../docs/TngisBadge.jsx", () => ({ default: () => null }));
vi.mock("../docs/DialogHost.jsx", () => ({ default: () => null }));

const { useStore } = await import("../store/useStore.js");
const { DS } = await import("../lib/dataSource.js");
const { default: Home } = await import("./Home.jsx");
const { default: App } = await import("../App.jsx");
const { showParcel } = await import("../map/navigation.js");

const $ = (s) => document.querySelector(s);
const go = (hash) =>
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });

beforeEach(() => {
  history.replaceState(null, "", "/");
  useStore.setState({ meta: null, dialog: null, parcel: null, mapApi: null });
  DS.meta.mockClear();
});
afterEach(cleanup);

describe("home page", () => {
  it("has the hero with Start and Tools", async () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Check a plot before you buy it.");
    expect($("#homeStart")).toBeTruthy();
    expect($("#homeTools")).toBeTruthy();
    await screen.findByText(/1,23,456 survey plots · 210 villages · 2 districts/);
  });
  it("Start opens the map page", () => {
    render(<Home />);
    fireEvent.click($("#homeStart"));
    expect(location.hash).toBe("#map");
  });
  it("Tools opens the tools dialog without leaving the home page", () => {
    render(<Home />);
    fireEvent.click($("#homeTools"));
    expect(useStore.getState().dialog.kind).toBe("tools");
    expect(location.hash).toBe("");
  });
  it("does not ask for the coverage again when it is known, and hides it when the server is down", async () => {
    useStore.setState({ meta: { parcels: 5, villages: 1, districts: [] } });
    render(<Home />);
    expect(DS.meta).not.toHaveBeenCalled();
    expect($("#homeCover").textContent).toBe("5 survey plots · 1 villages");
    cleanup();
    useStore.setState({ meta: null });
    DS.meta.mockRejectedValueOnce(new Error("down"));
    render(<Home />);
    await waitFor(() => expect(DS.meta).toHaveBeenCalled());
    expect($("#homeCover")).toBeNull();
  });
});

describe("pages", () => {
  it("starts on the home page and does not load the map until Start", () => {
    render(<App />);
    expect($("#home")).toBeTruthy();
    expect($("#map")).toBeNull();
  });
  it("opens the map, keeps it while home is shown, and the logo goes home", () => {
    render(<App />);
    go("#map");
    expect($("#home")).toBeNull();
    expect($(".map-page").hidden).toBe(false);
    fireEvent.click($("#hdHome"));
    go(location.hash);
    expect($("#home")).toBeTruthy();
    expect($(".map-page").hidden).toBe(true); // kept, so the map stays where it was
    expect($("#map")).toBeTruthy();
  });
  it("a link to /#map opens straight on the map", () => {
    history.replaceState(null, "", "/#map");
    render(<App />);
    expect($("#home")).toBeNull();
    expect($("#map")).toBeTruthy();
  });
  it("a plot found from Tools on the home page opens the map", () => {
    render(<App />);
    act(() => showParcel({ id: 1, centroid: [10.5, 78.5] }));
    expect(location.hash).toBe("#map");
    expect(useStore.getState().parcel.id).toBe(1);
  });
});
