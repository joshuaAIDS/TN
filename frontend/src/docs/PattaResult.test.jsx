import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("../report/openReport.js", () => ({ openReport: vi.fn() }));
const { PattaResult, AregResult } = await import("./PattaResult.jsx");

describe("PattaResult", () => {
  it("fields table, multi-cell rows, pdf link, hint", () => {
    const { container } = render(
      <PattaResult
        sid="a b"
        r={{ fields: { Owner: "X <b>" }, rows: [["a", "b"], ["c", "d", "e"]], pdf_available: true }}
      />,
    );
    const tabs = container.querySelectorAll("table.dtab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0].textContent).toBe("OwnerX <b>");
    expect(tabs[0].querySelector("b")).toBeNull(); // escaped
    expect(tabs[1].textContent).toBe("cde"); // 2-cell row dropped
    expect(container.querySelector("a.dbtn").getAttribute("href")).toBe("/api/docs/patta/download/a%20b");
    expect(container.querySelector(".dhint").textContent).toMatch(/^Owner details are shown/);
  });
  it("download buttons: portal PDF with a file name, and 'save these details' for the record", () => {
    const { container } = render(
      <PattaResult sid="7" label="Patta, survey 12/3, Kovur" r={{ fields: { Owner: "X" }, pdf_available: true }} />,
    );
    expect(container.querySelector("a.dbtn").getAttribute("download")).toBe("Patta_survey-12-3_Kovur.pdf");
    expect(container.querySelector(".ecbtns button").textContent).toBe("Save these details as PDF");
  });
  it("no record and no PDF -> no download buttons", () => {
    const { container } = render(<PattaResult sid="7" r={{}} />);
    expect(container.querySelector(".ecbtns")).toBeNull();
  });
  it("object rows and sandboxed portal table", () => {
    const { container } = render(<PattaResult sid="1" r={{ rows: [{ A: 1, B: 2 }], table_html: "<tr><td>q</td></tr>" }} />);
    expect(container.querySelector("table.dtab").textContent).toBe("AB12");
    const f = container.querySelector("iframe");
    expect(f.getAttribute("sandbox")).toBe("");
    expect(f.getAttribute("srcdoc")).toContain("<table><tr><td>q</td></tr></table>");
  });
});

describe("AregResult", () => {
  it("restricted", () => {
    const { container } = render(
      <AregResult sid="1" r={{ land: { verdict: "restricted", labels: ["Temple", "Dry"], flags: ["temple", "dry"] } }} />,
    );
    expect(container.querySelector(".loanbox.bad b").textContent).toBe("Flag: Temple");
    expect(container.querySelector(".ecbtns button").textContent).toBe("Prepare land report");
  });
  it("private with words and pdf", () => {
    const { container } = render(
      <AregResult sid="1" r={{ pdf_available: true, land: { verdict: "private", labels: ["Wet"], words: { k: ["v"] } } }} />,
    );
    expect(container.querySelector(".loanbox.good .m").textContent).toContain("Also noted: Wet.");
    expect(container.textContent).toContain("Words found: k: v");
    const a = [...container.querySelectorAll("a.dbtn")].map((x) => [x.textContent, x.getAttribute("href")]);
    expect(a).toEqual([["Download A-Register extract (PDF)", "/api/docs/areg/download/1"]]);
    expect(container.querySelector("a.dbtn").getAttribute("download")).toBe("A-Register.pdf");
  });
  it("unclear, tslr pdf", () => {
    const { container } = render(<AregResult tslr sid="9" r={{ pdf_available: true, land: {} }} />);
    expect(container.querySelector(".loanbox b").textContent).toBe("Land type unclear");
    expect(container.querySelector("a.dbtn").getAttribute("href")).toBe("/api/docs/tslr/download/9");
  });
});
