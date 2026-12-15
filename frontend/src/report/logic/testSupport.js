// Shared by the logic tests: loads the legacy report.js in a Node vm (exported as LG).
// The legacy file is read as text and a copy is evaluated with an extra `return {...}` appended
// inside the IIFE; legacy/ itself is never modified.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const legacyPath = path.resolve(here, "../../../../legacy/report.js");

function loadLegacy() {
  const src = fs.readFileSync(legacyPath, "utf8");
  const tail = "return { init, open, close, _score: score };";
  if (!src.includes(tail)) throw new Error("legacy report.js: IIFE return statement not found");
  const patched = src.replace(
    tail,
    `return { score, ruleText, factsForAI, ownership, gvParse, gvFacts, namesMatch, nameKey,
      restrictedLabels, RESTRICTED, years, NEAR_ORDER, FAC_RANK, TRANSFER };`,
  );
  const noop = () => {};
  const el = () => ({
    style: {},
    classList: { add: noop, remove: noop },
    addEventListener: noop,
    appendChild: noop,
    querySelector: () => el(),
  });
  const ctx = {
    document: { getElementById: () => null, createElement: el, addEventListener: noop, body: el() },
    window: {},
    localStorage: { getItem: () => null, setItem: noop },
    location: { origin: "http://x" },
    matchMedia: () => ({ matches: false }),
    fetch: async () => ({}),
    console,
    Date,
    Math,
    JSON,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  return vm.runInContext(patched + "\n;LandReport", ctx);
}
export const LG = loadLegacy();
