// Test helper for the body components. The legacy string builders (legacy/report.js, never modified) run in a
// Node vm, and the markup they build is compared with the React output: same tags, classes and attributes.
// The wording has been revised since, so the current text is pinned by a snapshot instead.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { render } from "@testing-library/react";

const here = path.dirname(fileURLToPath(import.meta.url));
const legacySrc = fs.readFileSync(path.resolve(here, "../../../../legacy/report.js"), "utf8");
const EXPOSE = `return { icon, tag, card, kv, scoreBlock, aregBody, waterBody, gvBody, nearbyBody, facilitiesBody,
  nuisanceBody, waqfBody, powerBody, burialBody, tasmacBody, gwBody, notChecked, ownershipBody, sketch };`;
const marker = "return { init, open, close, _score: score };";
if (!legacySrc.includes(marker)) throw new Error("legacy/report.js return line changed; update the harness");

/** The legacy string builders (icon, tag, card, kv, ..., sketch). */
export const L = vm.runInNewContext(`${legacySrc.replace(marker, EXPOSE)}\n;LandReport;`, {
  document: { getElementById: () => null, addEventListener() {} },
  window: {},
  localStorage: { getItem: () => null, setItem() {} },
  matchMedia: () => ({ matches: false }),
  fetch: (...a) => globalThis.fetch(...a),
  console,
  Math,
  Date,
  String,
  Number,
  Object,
  Set,
  Array,
  JSON,
  isNaN,
  Promise,
  setTimeout,
});

/** Normalised signature of an HTML string: tags, sorted attributes and (unless `text` is false) trimmed text. */
export function sig(html, { text = true } = {}) {
  const d = document.createElement("div");
  d.innerHTML = html;
  const out = [];
  const walk = (n) => {
    if (n.nodeType === 3) {
      const t = n.textContent.replace(/\s+/g, " ").trim();
      if (t && text) out.push(JSON.stringify(t));
    } else if (n.nodeType === 1) {
      const attrs = [...n.attributes]
        .map((a) => `${a.name}=${a.name === "style" ? a.value.replace(/[\s;]/g, "") : a.value}`)
        .sort()
        .join(" ");
      out.push(`<${n.tagName.toLowerCase()} ${attrs}>`);
      n.childNodes.forEach(walk);
      out.push("</>");
    }
  };
  d.childNodes.forEach(walk);
  return out.join("\n");
}

const textOf = (html) => {
  const d = document.createElement("div");
  d.innerHTML = html.replace(/<br\s*\/?>/g, "\n");
  return d.textContent.replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
};

/** render(element): the same markup as the legacy html, and the text as in the snapshot. */
export function same(legacyHtml, element) {
  const { container } = render(element);
  expect(sig(container.innerHTML, { text: false })).toBe(sig(legacyHtml, { text: false }));
  expect(textOf(container.innerHTML)).toMatchSnapshot();
  return container;
}

export const geom = {
  type: "Polygon",
  coordinates: [
    [
      [78.1, 10.1],
      [78.1004, 10.1],
      [78.1004, 10.1003],
      [78.1, 10.1003],
      [78.1, 10.1],
    ],
  ],
};
export const plotBase = { id: "P1", survey_no: "12/3", area_sqm: 2000, geometry: geom };
export const noGeom = { survey_no: "5", area_sqm: 500 };
