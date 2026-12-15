import { describe, it, expect, vi, beforeEach } from "vitest";
import { createPicker, perFrame } from "./interaction.js";
import { useStore } from "../store/useStore.js";
import { createLoaders } from "./loaders.js";
import { DS } from "../lib/dataSource.js";

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
};

describe("perFrame", () => {
  it("runs once per frame with the latest arguments, and cancel drops the pending call", () => {
    const frames = [];
    const fn = vi.fn();
    const run = perFrame(fn, (cb) => frames.push(cb), vi.fn());
    run(1);
    run(2);
    run(3);
    expect(frames).toHaveLength(1);
    frames[0]();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(3);
    run(4);
    run.cancel();
    expect(frames).toHaveLength(2);
  });
});

describe("createPicker", () => {
  beforeEach(() => useStore.setState({ parcel: null, pin: null, facts: {}, status: "" }));

  it("a slow answer to an older click never replaces the newer selection", async () => {
    const first = deferred(),
      second = deferred();
    const get = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const pick = createPicker(get);
    const a = pick(1, 1);
    const b = pick(2, 2);
    expect(get.mock.calls[0][2].signal.aborted).toBe(true);
    second.resolve({ id: 2, survey_no: "2" });
    await b;
    first.resolve({ id: 1, survey_no: "1" });
    await a;
    expect(useStore.getState().parcel.id).toBe(2);
  });

  it("an empty spot clears the selection and an error is reported in the status line", async () => {
    useStore.setState({ parcel: { id: 9 } });
    await createPicker(async () => null)(0, 0);
    expect(useStore.getState().parcel).toBeNull();
    await createPicker(async () => {
      throw new Error("502 /api/parcel");
    })(0, 0);
    expect(useStore.getState().status).toBe("This plot could not be loaded: 502 /api/parcel");
  });
});

describe("view loaders", () => {
  const fakeMap = (zoom = 16) => {
    const data = {};
    const view = { w: 78, s: 10, e: 78.01, n: 10.01 };
    return {
      data,
      view,
      getZoom: () => zoom,
      getBounds: () => ({ getWest: () => view.w, getSouth: () => view.s, getEast: () => view.e, getNorth: () => view.n }),
      getSource: (id) => ({ setData: (fc) => (data[id] = fc) }),
    };
  };

  it("a new survey request cancels the one in flight, and only the newer answer is drawn", async () => {
    const reqs = [];
    const spy = vi.spyOn(DS, "parcelsInView").mockImplementation((box, { signal }) => {
      const d = deferred();
      reqs.push({ d, signal });
      return d.promise;
    });
    const map = fakeMap();
    const L = createLoaders(map);
    const one = L.loadSurveys();
    map.view.w += 1; // the map moved outside the loaded box
    map.view.e += 1;
    const two = L.loadSurveys();
    expect(reqs[0].signal.aborted).toBe(true);
    reqs[1].d.resolve({ features: [{ id: "new" }], truncated: false });
    reqs[0].d.resolve({ features: [{ id: "old" }], truncated: false });
    await Promise.all([one, two]);
    expect(map.data.surveys.features[0].id).toBe("new");
    expect(useStore.getState().status).toBe("1 survey plot in view");
    L.dispose();
    spy.mockRestore();
  });

  it("dispose cancels every request in flight", async () => {
    let signal;
    const spy = vi.spyOn(DS, "parcelsInView").mockImplementation((b, o) => {
      signal = o.signal;
      return new Promise(() => {});
    });
    const L = createLoaders(fakeMap());
    L.loadSurveys();
    L.dispose();
    expect(signal.aborted).toBe(true);
    spy.mockRestore();
  });
});
