import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import ReportPage from "./ReportPage.jsx";
import { SECTIONS, soloCss, originalDocs } from "./sections.js";
import { Card } from "./bodies/ui/Card.jsx";
import { Sec } from "./page/SecContext.jsx";

afterEach(cleanup);

const NOW = new Date("2026-03-05T10:00:00Z");
const plot = () => ({
  id: 7,
  survey_no: "12",
  village: "Kovur",
  taluk: "Poonamallee",
  district: "Chengalpattu",
  lgd: 1,
  area_sqm: 1000,
  centroid: [80, 10],
  geometry: { type: "Polygon", coordinates: [[[80, 10], [80.001, 10], [80.001, 10.001], [80, 10]]] },
});

describe("report sections for 'Download separately'", () => {
  it("every section in the menu is on the page exactly once, and every tagged section is in the menu", () => {
    const { container } = render(<ReportPage parcel={plot()} facts={{}} now={NOW} />);
    const onPage = [...container.querySelectorAll("[data-sec]")].map((e) => e.dataset.sec);
    expect(new Set(onPage).size).toBe(onPage.length);
    expect([...onPage].sort()).toEqual(SECTIONS.map((s) => s.id).sort());
  });

  it("each tagged section is a direct child of the paper, between the title block and the disclaimer", () => {
    const { container } = render(<ReportPage parcel={plot()} facts={{}} now={NOW} />);
    const paper = container.querySelector(".paper");
    for (const el of container.querySelectorAll("[data-sec]")) expect(el.parentElement).toBe(paper);
    expect(paper.firstElementChild.className).toBe("hero");
    expect(paper.lastElementChild.className).toBe("disc");
  });

  it("menu groups: records first, then site checks, each label unique", () => {
    const groups = SECTIONS.map((s) => s.group);
    expect(groups.indexOf("site")).toBe(groups.lastIndexOf("records") + 1);
    expect(new Set(SECTIONS.map((s) => s.label)).size).toBe(SECTIONS.length);
    expect(SECTIONS.every((s) => /^[a-z]+$/.test(s.id))).toBe(true); // safe inside the print CSS selector
  });

  it("a Card outside a <Sec> carries no section id", () => {
    const { container } = render(
      <>
        <Card ic="doc" title="Plain card">x</Card>
        <Sec id="patta">
          <Card ic="doc" title="Tagged card">y</Card>
        </Sec>
      </>,
    );
    const [plain, tagged] = container.querySelectorAll("section.rsec");
    expect(plain.hasAttribute("data-sec")).toBe(false);
    expect(tagged.dataset.sec).toBe("patta");
  });

  it("solo print CSS applies to print only and keeps the title block, one section and the disclaimer", () => {
    const css = soloCss("fmb");
    expect(css.startsWith("@media print{")).toBe(true);
    expect(css).toContain(':not(.hero):not(.disc):not([data-sec="fmb"]){display:none !important}');
    expect(css).toContain(".hero > :not(.hl){display:none !important}"); // the whole-report score is hidden
  });

  it("original documents: patta prefers the eservices PDF over the TNGIS view; empty links are skipped", () => {
    expect(originalDocs({ patta: { pdf_url: "/p", view_url: "/v" } })[0].url).toBe("/p");
    expect(originalDocs({ patta: { view_url: "/v" } })[0].url).toBe("/v");
    expect(originalDocs({ patta: { pdf_url: "" }, fmb: { pdf_url: null }, ec: {} })).toEqual([]);
    expect(originalDocs({ areg: { pdf_url: "/a" } })).toEqual([{ id: "areg", label: "A-Register extract (PDF)", url: "/a" }]);
  });
});
