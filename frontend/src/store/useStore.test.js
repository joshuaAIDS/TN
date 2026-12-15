import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { CACHE_MAX, useStore } from "./useStore.js";

const KEY = "pc_saved_records_v1";
const plot = (n) => ({ id: n, district: "D", taluk: "T", village: "V", survey_no: String(n) });
const saved = () => JSON.parse(localStorage.getItem(KEY) || "{}");

describe("saved records", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({ facts: {}, parcel: null, dialog: null, chain: null });
  });
  afterEach(() => vi.restoreAllMocks());

  it("keeps only the record facts, and a selected plot gets them back", () => {
    useStore.getState().setFact(plot(1), { ec: { a: 1 }, guideline: { b: 2 } });
    expect(saved()["d|t|v|1"].facts).toEqual({ ec: { a: 1 } });
    useStore.setState({ facts: {} });
    useStore.getState().selectParcel(plot(1), 0, 0);
    expect(useStore.getState().getFacts(plot(1)).ec).toEqual({ a: 1 });
  });

  it("a plot with nothing saved adds no entry to the in-memory facts", () => {
    useStore.getState().selectParcel(plot(2), 0, 0);
    expect(useStore.getState().facts).toEqual({});
  });

  it("drops records older than 30 days", () => {
    localStorage.setItem(KEY, JSON.stringify({ "d|t|v|3": { saved: Date.now() - 31 * 864e5, facts: { ec: {} } } }));
    useStore.getState().selectParcel(plot(3), 0, 0);
    expect(useStore.getState().getFacts(plot(3)).ec).toBeUndefined();
    useStore.getState().setFact(plot(4), "ec", {});
    expect(Object.keys(saved())).toEqual(["d|t|v|4"]);
  });

  it("is bounded to CACHE_MAX entries, newest first", () => {
    const now = Date.now();
    const many = Object.fromEntries(
      Array.from({ length: CACHE_MAX + 20 }, (_, i) => [`k${i}`, { saved: now - i * 1000, facts: { ec: {} } }]),
    );
    localStorage.setItem(KEY, JSON.stringify(many));
    useStore.getState().setFact(plot(5), "ec", {});
    const keys = Object.keys(saved());
    expect(keys).toHaveLength(CACHE_MAX);
    expect(keys[0]).toBe("d|t|v|5");
    expect(keys).not.toContain(`k${CACHE_MAX + 19}`);
  });

  it("when storage is full, drops the oldest entries so the new record is still saved", () => {
    const now = Date.now();
    const old = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, { saved: now - (i + 1) * 1000, facts: { ec: {} } }]));
    localStorage.setItem(KEY, JSON.stringify(old));
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (k, v) {
      if (v.length > 600) throw new DOMException("full", "QuotaExceededError");
      return real.call(this, k, v);
    });
    useStore.getState().setFact(plot(6), "ec", { x: 1 });
    const c = saved();
    expect(c["d|t|v|6"].facts.ec).toEqual({ x: 1 });
    expect(Object.keys(c).length).toBeLessThan(41);
  });
});

describe("dialogs", () => {
  it("closing by the user also stops the land-report run", () => {
    useStore.setState({ chain: { steps: ["ec"], i: 0 } });
    useStore.getState().openDialog("ec");
    useStore.getState().closeDialog();
    expect(useStore.getState().chain).not.toBeNull();
    useStore.getState().openDialog("ec");
    useStore.getState().closeDialog({ byUser: true });
    expect(useStore.getState().chain).toBeNull();
    expect(useStore.getState().dialog).toBeNull();
  });
});
