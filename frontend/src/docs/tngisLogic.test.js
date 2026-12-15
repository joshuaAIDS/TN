import { vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileUrl, tngisFacts, tngisOnLoad } from "./tngisLogic.js";

// run the legacy saveTngis (legacy/docs.js) on the same input and compare
const legacy = fs.readFileSync(path.resolve(__dirname, "../../../legacy/docs.js"), "utf8");
const a = legacy.indexOf("const fileUrl = (f)");
const b = legacy.indexOf("function renderTngis");
function legacySave(r, when) {
  const F = {};
  const subs = [];
  const ctx = {
    enc: encodeURIComponent,
    factsFor: () => F,
    rememberSub: (p, v) => subs.push(v),
    persist: () => {},
    Date: class extends Date {
      toISOString() {
        return when;
      }
    },
  };
  vm.createContext(ctx);
  vm.runInContext(legacy.slice(a, b) + "\nthis.saveTngis = saveTngis;", ctx);
  ctx.saveTngis({ id: 1 }, r);
  return { F: JSON.parse(JSON.stringify(F)), subs };
}

const R = {
  info: { ulpin: "U123", survey: "12", subdiv: "3A", village: "V" },
  owners: [
    ["S.No", "Owner Name", "Share"],
    ["1", "Alice", "1/2"],
    ["2", "Bob", "1/2"],
  ],
  land_details_rows: [
    ["Dry", "1.2 ha"],
    ["a", "b", "c"],
    ["", "x"],
  ],
  patta_view: { file: "a b.pdf" },
  fmb: { file: "fmb.pdf" },
  guideline_text: "Rs 100",
  land: { x: 1 },
  facilities: { School: [{ name: "S", km: 1 }] },
};

describe("tngisFacts", () => {
  it("matches the legacy saveTngis", () => {
    const when = "2026-01-02T03:04:05.000Z";
    const old = legacySave(R, when);
    expect(JSON.parse(JSON.stringify(tngisFacts(R, when)))).toEqual(old.F);
    expect(old.subs).toEqual(["3A"]);
  });
  it("matches legacy without header / fmb / info", () => {
    const when = "t";
    const r = { owners: [["1", "Zed"]], info: { survey: "5", subdiv: "-" } };
    const old = legacySave(r, when);
    const mine = JSON.parse(JSON.stringify(tngisFacts(r, when)));
    expect(mine).toEqual(old.F);
    expect(mine.fmb).toBeUndefined();
    expect(mine.patta.surveys).toEqual(["5"]);
  });
  it("fileUrl", () => {
    expect(fileUrl({ file: "a b.pdf" })).toBe("/api/docs/tngis/file/a%20b.pdf");
    expect(fileUrl(null)).toBe("");
  });
});

describe("tngisOnLoad", () => {
  const mk = (st, asked) => {
    const store = { pc_tngis_asked: asked };
    return {
      api: vi.fn(async () => {
        if (st instanceof Error) throw st;
        return st;
      }),
      setTngis: vi.fn(),
      openLogin: vi.fn(),
      storage: {
        getItem: (k) => store[k] ?? null,
        setItem: (k, v) => (store[k] = v),
        removeItem: (k) => delete store[k],
      },
      store,
    };
  };
  it("stays quiet when not configured or the fetcher is down", async () => {
    const c = mk({ configured: false });
    expect(await tngisOnLoad(c)).toBe("off");
    expect(c.setTngis).not.toHaveBeenCalled();
    expect(await tngisOnLoad(mk(new Error("down")))).toBe("off");
  });
  it("logged in: badge only", async () => {
    const c = mk({ configured: true, logged_in: true });
    expect(await tngisOnLoad(c)).toBe("in");
    expect(c.setTngis).toHaveBeenCalledWith({ configured: true, loggedIn: true });
    expect(c.openLogin).not.toHaveBeenCalled();
  });
  it("not logged in: asks once per session", async () => {
    const c = mk({ configured: true, logged_in: false });
    expect(await tngisOnLoad(c)).toBe("asked");
    expect(c.openLogin).toHaveBeenCalledTimes(1);
    expect(c.store.pc_tngis_asked).toBe("1");
    expect(await tngisOnLoad(c)).toBe("out");
    expect(c.openLogin).toHaveBeenCalledTimes(1);
  });
  it("does not replace a dialog the person already opened, and asks again next time", async () => {
    const c = mk({ configured: true, logged_in: false });
    c.openLogin.mockReturnValueOnce(false);
    expect(await tngisOnLoad(c)).toBe("busy");
    expect(c.store.pc_tngis_asked).toBeUndefined();
    expect(await tngisOnLoad(c)).toBe("asked");
    expect(c.store.pc_tngis_asked).toBe("1");
  });
});
