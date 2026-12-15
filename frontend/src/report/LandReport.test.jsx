import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { useStore } from "../store/useStore.js";
import ReportPage from "./ReportPage.jsx";
import LandReportHost, { snapshot } from "./LandReport.jsx";
import { reportId, reportTitle, SUMMARY_RULES_FOOTER } from "./logic.js";

const sq = [
  [
    [80, 10],
    [80.001, 10],
    [80.001, 10.001],
    [80, 10.001],
    [80, 10],
  ],
];
const onMap = () => ({
  id: 4242,
  survey_no: "12",
  subdiv: "3",
  village: "Kovur",
  taluk: "Poonamallee",
  district: "Chengalpattu",
  lgd: 1234,
  area_sqm: 1000,
  centroid: [80.0005, 10.0005],
  neighbours: ["13", "14"],
  geometry: { type: "Polygon", coordinates: sq },
  road_widening: { status: "clear", sources_checked: ["NH centre lines"], nearest_nh: { road: "NH48", distance_m: 3200 } },
});
const offMap = () => ({ id: null, survey_no: "7", village: "Mylapore", taluk: "Mambalam", district: "Chennai", sro: "Mylapore", area_sqm: 0, centroid: [0, 0] });
const ecFacts = () => ({
  ec: { survey: "12", subdiv: "3", from: "1993-01-01", to: "2024-01-01", sro: "Poonamallee", nil: false, source: "tnreginet" },
  loans: { open_loans: 1, entries: [], loans: [{ doc_no: "1/2020", date: "2020-01-01", nature: "Mortgage", claimant: "Bank", amount: "100", status: "open", closed_by: [] }], verdict: "One loan is open." },
});

const summaryCalls = () => fetch.mock.calls.filter((c) => String(c[0]).includes("/report/summary"));
const NOW = new Date("2026-03-05T10:00:00Z");

beforeEach(() => {
  globalThis.fetch = vi.fn(() => new Promise(() => {}));
});
afterEach(() => {
  cleanup();
  useStore.getState().setReport(null);
  document.body.className = "";
});

describe("ReportPage", () => {
  it("renders the main sections for an on-map plot", () => {
    const p = onMap();
    const { container } = render(<ReportPage parcel={p} facts={ecFacts()} now={NOW} />);
    expect(container.querySelector("#landReport")).toBeTruthy();
    expect(container.querySelector("h1").textContent).toBe("Survey 12/3, Kovur.");
    expect(container.textContent).toContain(reportId(p, NOW).slice(3));
    expect(reportId(p, NOW)).toBe("LV-20260305-4242");
    expect(container.querySelector(".score .sn")).toBeTruthy();
    expect(container.textContent).toContain("Open loan");
    for (const h of ["Property", "Quick summary", "Red flags", "Coverage of this report", "Not covered by this report", "Recommended", "Not checked", "Records checked on"])
      expect(container.textContent).toContain(h);
    expect(container.querySelector("#rHead").textContent).toBe("Resolve before paying an advance");
    expect(container.querySelector("#rSketch")).toBeTruthy();
    expect(container.querySelector("#rSteps li")).toBeTruthy();
    expect(container.querySelector("#rBy").textContent).toBe(SUMMARY_RULES_FOOTER);
    expect(container.querySelector("#rAi")).toBeNull(); // no "AI" chip in the report
    expect(container.textContent).toContain(
      "Prepared automatically from the public records listed in this report. It has not been reviewed by an advocate and is not a legal opinion.",
    );
    expect(container.querySelectorAll("table.tb tr").length).toBeGreaterThan(1); // mortgage table
  });

  it("renders the uploaded-document variant (plot not on the map)", () => {
    const { container } = render(<ReportPage parcel={offMap()} facts={{}} now={NOW} />);
    expect(container.textContent).toContain("Not on map");
    expect(container.textContent).toContain("Registration office");
    expect(container.querySelector("#rSketch")).toBeNull();
    expect(container.textContent).toContain("the uploaded document only (plot not on the map)");
    expect(reportId(offMap(), NOW)).toMatch(/^LV-20260305-DOC\d{5}$/);
  });

  it("replaces the rule wording when the drafted summary arrives, and shows the failure otherwise", () => {
    const p = onMap();
    const { container, rerender } = render(
      <ReportPage
        parcel={p}
        facts={{}}
        now={NOW}
        ai={{ j: { headline: "AI head", summary: "AI sum", to_confirm: [{ title: "T1", detail: "D1", source: "S1" }], next_steps: ["Step A"], written_by: "TestAI" } }}
      />,
    );
    expect(container.querySelector("#rHead").textContent).toBe("Not conclusive"); // the verdict, never the drafted headline
    expect(container.querySelector("#rSum").textContent).toBe("AI sum");
    expect(container.querySelector("#rToc .toc b").textContent).toBe("T1");
    expect(container.querySelector("#rTocN").textContent).toBe("1");
    expect(container.querySelector("#rSteps li").textContent).toBe("Step A");
    expect(container.querySelector("#rBy").textContent).toContain("drafted by TestAI");
    rerender(<ReportPage parcel={p} facts={{}} now={NOW} ai={{ error: "HTTP 500" }} />);
    expect(container.querySelector("#rBy").textContent).toContain("the drafting service was unavailable: HTTP 500");
  });

  it("keeps the rule wording when the drafted text contradicts the verdict", () => {
    const { container } = render(
      <ReportPage parcel={onMap()} facts={ecFacts()} now={NOW} ai={{ j: { headline: "Clear title", summary: "No issues found. Good to buy.", written_by: "TestAI" } }} />,
    );
    expect(container.querySelector("#rSum").textContent).not.toContain("Good to buy");
    expect(container.querySelector("#rBy").textContent).toContain("disagreed with the verdict");
  });

  it("has one light theme and no theme toggle", () => {
    const { container } = render(<ReportPage parcel={onMap()} facts={{}} now={NOW} />);
    expect(container.querySelector("#rTheme")).toBeNull();
    expect(container.querySelector("#landReport").dataset.theme).toBeUndefined();
  });

  it("title helper", () => {
    expect(reportTitle(onMap())).toBe("Survey 12/3, Kovur");
  });
});

describe("LandReportHost", () => {
  it("renders nothing without a report", () => {
    const { container } = render(<LandReportHost />);
    expect(container.innerHTML).toBe("");
  });

  it("opens the modal, portals the report into the iframe, snapshot strips inModal, and closes", async () => {
    render(<LandReportHost />);
    act(() => useStore.getState().setReport({ parcel: onMap(), facts: {} }));
    expect(document.querySelector("#rModal")).toBeTruthy();
    expect(document.body.classList.contains("rmOpen")).toBe(true);
    expect(document.querySelector("#rmTitle").textContent).toBe("Survey 12/3, Kovur");
    const frame = document.querySelector("#rmFrame");
    await waitFor(() => expect(frame.contentDocument.querySelector("#landReport h1")).toBeTruthy());
    expect(frame.contentDocument.body.className).toContain("inModal");
    const html = snapshot(frame.contentDocument);
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('class="reportOpen"');
    expect(html).not.toContain("inModal\"");
    expect(html).toContain("Survey 12/3");
    expect(html).toContain("<script>");
    expect(frame.contentDocument.body.className).toContain("inModal"); // live doc untouched
    // the fetch for the AI summary was made once
    expect(summaryCalls()).toHaveLength(1);
    // Escape closes
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(document.querySelector("#rModal")).toBeNull());
    expect(document.body.classList.contains("rmOpen")).toBe(false);
  });

  it("aborts the AI request when closed and ignores it", async () => {
    render(<LandReportHost />);
    act(() => useStore.getState().setReport({ parcel: onMap(), facts: {} }));
    const signal = summaryCalls()[0][1].signal;
    expect(signal.aborted).toBe(false);
    fireEvent.click(document.querySelector("#rmClose"));
    expect(signal.aborted).toBe(true);
    expect(document.querySelector("#rModal")).toBeNull();
  });

  it("reopening for another plot cancels the previous request and shows the AI result of the new one", async () => {
    const calls = [];
    globalThis.fetch = vi.fn((url, init) => {
      if (!String(url).includes("/report/summary")) return new Promise(() => {}); // plot sketch neighbours
      return new Promise((res, rej) => {
        calls.push({ res, init });
        init.signal.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
      });
    });
    render(<LandReportHost />);
    act(() => useStore.getState().setReport({ parcel: onMap(), facts: {} }));
    const second = { ...onMap(), id: 999, survey_no: "55" };
    act(() => useStore.getState().setReport({ parcel: second, facts: {} }));
    expect(calls[0].init.signal.aborted).toBe(true);
    expect(calls[1].init.signal.aborted).toBe(false);
    expect(document.querySelector("#rmTitle").textContent).toBe("Survey 55/3, Kovur");
    await act(async () => {
      calls[1].res({ ok: true, status: 200, json: async () => ({ headline: "H", summary: "S", written_by: "Bot" }) });
    });
    await waitFor(() => expect(document.querySelector("#rmAi").textContent).toBe("Summary ready"));
    expect(document.querySelector("#rmAi").className).toBe("rm-ai done");
  });

  it("'Download separately' lists the portal PDFs and every report section, and prints one section", async () => {
    render(<LandReportHost />);
    act(() =>
      useStore.getState().setReport({ parcel: onMap(), facts: { ...ecFacts(), fmb: { when: "T", pdf_url: "/api/docs/fmb/results/x.pdf" } } }),
    );
    const frame = document.querySelector("#rmFrame");
    await waitFor(() => expect(frame.contentDocument.querySelector('[data-sec="patta"]')).toBeTruthy());
    fireEvent.click(document.querySelector("#rmSep"));
    const pop = document.querySelector(".rm-pop");
    const fmb = [...pop.querySelectorAll("a.rm-pi")].find((a) => a.textContent === "FMB sketch (PDF)");
    expect(fmb.getAttribute("href")).toBe("/api/docs/fmb/results/x.pdf");
    expect(fmb.getAttribute("download")).toBe("FMB-sketch_survey-12-3_Kovur.pdf");
    const items = [...pop.querySelectorAll("button.rm-pi")].map((b) => b.textContent);
    expect(items).toContain("Patta and chitta");
    expect(items).toContain("Encumbrance certificate");
    const print = vi.fn();
    frame.contentWindow.print = print;
    fireEvent.click([...pop.querySelectorAll("button.rm-pi")].find((b) => b.textContent === "Patta and chitta"));
    expect(print).toHaveBeenCalledTimes(1);
    expect(frame.contentDocument.head.textContent).toContain('[data-sec="patta"]');
    expect(document.querySelector(".rm-pop")).toBeNull();
  });

  it("printing one section adds its print CSS only until the print dialog closes", async () => {
    render(<LandReportHost />);
    act(() => useStore.getState().setReport({ parcel: onMap(), facts: ecFacts() }));
    const frame = document.querySelector("#rmFrame");
    await waitFor(() => expect(frame.contentDocument.querySelector('[data-sec="ec"]')).toBeTruthy());
    frame.contentWindow.print = vi.fn();
    fireEvent.click(document.querySelector("#rmSep"));
    fireEvent.click([...document.querySelectorAll(".rm-pop button.rm-pi")].find((b) => b.textContent === "Encumbrance certificate"));
    const solo = () => [...frame.contentDocument.head.querySelectorAll("style")].filter((s) => s.textContent.includes("data-sec"));
    expect(solo()).toHaveLength(1);
    expect(document.title).toBe("PlotChoice land report, Survey 12/3, Kovur, Encumbrance certificate");
    frame.contentWindow.dispatchEvent(new Event("afterprint"));
    expect(solo()).toHaveLength(0);
    // the full report afterwards prints everything
    fireEvent.click(document.querySelector("#rmPdf"));
    expect(solo()).toHaveLength(0);
    expect(frame.contentWindow.print).toHaveBeenCalledTimes(2);
  });

  it("the menu has no 'Original documents' group when no PDF was fetched, and closes on an outside click", async () => {
    render(<LandReportHost />);
    act(() => useStore.getState().setReport({ parcel: onMap(), facts: {} }));
    const frame = document.querySelector("#rmFrame");
    await waitFor(() => expect(frame.contentDocument.querySelector("[data-sec]")).toBeTruthy());
    fireEvent.click(document.querySelector("#rmSep"));
    expect(document.querySelector("#rmSep").getAttribute("aria-expanded")).toBe("true");
    const heads = [...document.querySelectorAll(".rm-pop .rm-ph")].map((h) => h.textContent);
    expect(heads).toEqual(["Report sections: records", "Report sections: site checks"]);
    expect(document.querySelector(".rm-pop a")).toBeNull();
    fireEvent.mouseDown(document.querySelector("#rmTitle"));
    expect(document.querySelector(".rm-pop")).toBeNull();
  });

  it("the menu lists the portal PDFs saved with the plot (Patta from eservices, A-Register, EC)", async () => {
    render(<LandReportHost />);
    const facts = {
      ...ecFacts(),
      ec: { ...ecFacts().ec, download_url: "/api/docs/ec/download/e1" },
      patta: { when: "T", fields: {}, rows: [], surveys: [], pdf_url: "/api/docs/patta/download/p1" },
      areg: { when: "T", land: {}, fields: {}, pdf_url: "/api/docs/areg/download/a1" },
    };
    act(() => useStore.getState().setReport({ parcel: onMap(), facts }));
    fireEvent.click(document.querySelector("#rmSep"));
    const links = [...document.querySelectorAll(".rm-pop a.rm-pi")].map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("download")]);
    expect(links).toEqual([
      ["Patta / Chitta (PDF)", "/api/docs/patta/download/p1", "Patta-Chitta_survey-12-3_Kovur.pdf"],
      ["A-Register extract (PDF)", "/api/docs/areg/download/a1", "A-Register-extract_survey-12-3_Kovur.pdf"],
      ["Encumbrance certificate (PDF)", "/api/docs/ec/download/e1", "Encumbrance-certificate_survey-12-3_Kovur.pdf"],
    ]);
    fireEvent.click(document.querySelector(".rm-pop a.rm-pi"));
    expect(document.querySelector(".rm-pop")).toBeNull();
  });

  it("shows an unavailable state when the summary request fails", async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({ detail: "no key" }) }));
    render(<LandReportHost />);
    act(() => useStore.getState().setReport({ parcel: onMap(), facts: {} }));
    await waitFor(() => expect(document.querySelector("#rmAi").className).toBe("rm-ai off"));
    expect(document.querySelector("#rmAi").title).toBe("no key");
  });
});
