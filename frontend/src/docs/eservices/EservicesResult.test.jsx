import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup } from "@testing-library/react";

vi.mock("../../report/openReport.js", () => ({ openReport: vi.fn() }));
vi.mock("../../lib/download.js", async (orig) => ({ ...(await orig()), printHtml: vi.fn() }));
const { default: EservicesResult } = await import("./EservicesResult.jsx");
const { printHtml } = await import("../../lib/download.js");

const p = { survey_no: "12", subdiv: "3", village: "Kovur" };
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("EservicesResult: download options after the OTP", () => {
  it("shows nothing before a record is read", () => {
    const { container } = render(<EservicesResult result={null} isFmb p={p} />);
    expect(container.querySelector("#xResult").innerHTML).toBe("");
  });

  it("FMB: a Download button named after the plot, plus Open in new tab", () => {
    const url = "/api/docs/fmb/results/FMB_x.pdf";
    const { container } = render(<EservicesResult result={{ r: { pdf_url: url }, sid: "s" }} isFmb p={p} />);
    const [dl, open] = container.querySelectorAll("a.dbtn");
    expect(dl.textContent).toBe("Download FMB sketch (PDF)");
    expect(dl.getAttribute("href")).toBe(url);
    expect(dl.getAttribute("download")).toBe("FMB-sketch_survey-12-3_Kovur.pdf");
    expect(open.textContent).toBe("Open in new tab");
    expect(open.getAttribute("target")).toBe("_blank");
    expect(open.getAttribute("download")).toBeNull();
  });

  it("FMB read without a PDF says so instead of a broken link", () => {
    const { container } = render(<EservicesResult result={{ r: {}, sid: "s" }} isFmb p={p} />);
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent).toContain("did not return a PDF");
  });

  it("Patta: portal PDF downloads under the plot's name; the details can be saved as a PDF", () => {
    const r = { fields: { Owner: "Ravi" }, rows: [["S.No", "Sub", "Extent"]], pdf_available: true };
    const { container, getByText } = render(<EservicesResult result={{ r, sid: "ab-1" }} p={p} />);
    const dl = container.querySelector("a.dbtn");
    expect(dl.textContent).toBe("Download Patta PDF");
    expect(dl.getAttribute("href")).toBe("/api/docs/patta/download/ab-1");
    expect(dl.getAttribute("download")).toBe("Patta_survey-12-3_Kovur.pdf");
    fireEvent.click(getByText("Save these details as PDF"));
    expect(printHtml).toHaveBeenCalledTimes(1);
    const [title, html] = printHtml.mock.calls[0];
    expect(title).toBe("Patta, survey 12/3, Kovur");
    expect(html).toContain("<th>Owner</th>") && expect(html).toContain("Ravi");
    expect(html).toContain("Extent");
    expect(html).not.toContain("Owner details are shown"); // only the record, not the hint
  });

  it("Patta without a portal PDF still offers 'Save these details as PDF' as the main button", () => {
    const { getByText, container } = render(<EservicesResult result={{ r: { fields: { Owner: "Ravi" } }, sid: "s" }} p={p} />);
    expect(container.querySelector("a.dbtn")).toBeNull();
    expect(getByText("Save these details as PDF").className).toBe("dbtn");
  });

  it("A-Register: extract downloads under the plot's name", () => {
    const r = { pdf_available: true, land: { verdict: "private" } };
    const { container } = render(<EservicesResult result={{ r, sid: "9" }} isAreg p={p} />);
    const dl = [...container.querySelectorAll("a.dbtn")].find((a) => a.textContent.includes("A-Register"));
    expect(dl.getAttribute("href")).toBe("/api/docs/areg/download/9");
    expect(dl.getAttribute("download")).toBe("A-Register_survey-12-3_Kovur.pdf");
  });
});
