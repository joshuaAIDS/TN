// The plot sketch: the same SVG as the legacy builder.
import { render, cleanup, waitFor } from "@testing-library/react";
import { PlotSketch } from "../bodies.jsx";
import { L, sig, geom, plotBase } from "./legacyKit.js";

afterEach(cleanup);

describe("PlotSketch", () => {
  const neighbour = {
    id: "P2",
    properties: { s: "13" },
    geometry: {
      type: "MultiPolygon",
      coordinates: [
        [
          [
            [78.1004, 10.1],
            [78.1008, 10.1],
            [78.1008, 10.1003],
            [78.1004, 10.1003],
            [78.1004, 10.1],
          ],
        ],
      ],
    },
  };
  const me = { id: "P1", properties: { s: "12/3" }, geometry: geom };
  const stubFetch = (impl) => vi.stubGlobal("fetch", vi.fn(impl));
  afterEach(() => vi.unstubAllGlobals());

  it("shows the placeholder, then the same svg as the legacy", async () => {
    stubFetch(async () => ({ json: async () => ({ features: [me, neighbour] }) }));
    const legacy = await L.sketch(plotBase);
    const { container } = render(<PlotSketch p={plotBase} />);
    expect(container.textContent).toBe("Drawing the plot…");
    await waitFor(() => expect(container.querySelector("svg.sketch")).toBeTruthy());
    expect(sig(container.innerHTML)).toBe(sig(legacy));
    expect(container.querySelectorAll("path.me").length).toBe(1);
    expect(container.querySelectorAll("path.nb").length).toBe(1);
    expect(container.querySelector("text.lme").textContent).toBe("12/3");
    expect(container.querySelector("text.lnb").textContent).toBe("13");
    expect(globalThis.fetch.mock.calls[0][0]).toMatch(/^\/api\/parcels\?bbox=78\.0\d+,10\.0\d+,78\.1\d+,10\.1\d+$/);
  });
  it("draws the plot alone when the fetch fails (plot is added with its own survey no)", async () => {
    stubFetch(async () => {
      throw new Error("offline");
    });
    const legacy = await L.sketch(plotBase);
    const { container } = render(<PlotSketch p={plotBase} />);
    await waitFor(() => expect(container.querySelector("svg.sketch")).toBeTruthy());
    expect(sig(container.innerHTML)).toBe(sig(legacy));
    expect(container.querySelectorAll("path").length).toBe(2); // plot + north arrow
    expect(container.querySelector("text.lme").textContent).toBe("12/3");
  });
  it("does not set state after unmount and aborts the request", async () => {
    let signal;
    let resolve;
    stubFetch((_url, opt) => {
      signal = opt.signal;
      return new Promise((r) => (resolve = r));
    });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<PlotSketch p={plotBase} />);
    unmount();
    expect(signal.aborted).toBe(true);
    resolve({ json: async () => ({ features: [] }) });
    await new Promise((r) => setTimeout(r, 10));
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });
});
