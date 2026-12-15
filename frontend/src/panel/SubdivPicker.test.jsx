import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { useStore } from "../store/useStore.js";
import { subFor } from "../lib/subdiv.js";
import SubdivPicker from "./SubdivPicker.jsx";
import { isSub, normaliseSub, pickerNote } from "./subdivPick.js";
import { recordsLabel, reportTitle } from "../report/logic/plot.js";

const plot = {
  id: 7,
  village: "Vilathuppatti",
  survey_no: "369",
  subdiv: "2",
  rev_codes: { district: "22", taluk: "14", village: "036" },
};
const okLive = (list, known = true) => ({
  state: "ok",
  known,
  subdivisions: list,
  source: "eservices.tn.gov.in, View Patta (rural)",
  fetched_at: "2026-11-28T05:10:00+00:00",
});

describe("sub-division entry rules", () => {
  it("normalises what the person types", () => {
    expect(normaliseSub(" /2b ")).toBe("2B");
    expect(normaliseSub("1a 2")).toBe("1A2");
  });
  it("accepts revenue-style codes only", () => {
    for (const v of ["2", "2B", "1A2", "1/A", "11B/3"]) expect(isSub(v)).toBe(true);
    for (const v of ["", "2-B", "ABCDEFG", "1/2/3/4", "२"]) expect(isSub(v)).toBe(false);
  });
});

describe("pickerNote", () => {
  it("says nothing before eservices is asked", () => {
    expect(pickerNote("369", "2", null).text).toBe("");
  });
  it("confirms a listed sub-division in green and flags an unlisted one in amber", () => {
    expect(pickerNote("369", "2B", okLive(["1", "2A", "2B"]))).toMatchObject({ tone: "ok" });
    const miss = pickerNote("369", "2C", okLive(["1", "2A", "2B"]));
    expect(miss.tone).toBe("confirm");
    expect(miss.text).toMatch(/^369\/2C is not listed on eservices today\. Check the number on the Patta or FMB\./);
  });
  it("names the source and when it was checked", () => {
    expect(pickerNote("369", "2B", okLive(["2B"])).text).toMatch(/eservices\.tn\.gov\.in, View Patta \(rural\), checked /);
  });
  it("offers manual entry when the live check is not possible", () => {
    for (const state of ["rate_limited", "fetcher_down", "failed", "no_codes"])
      expect(pickerNote("369", "2", { state }).text).toMatch(/enter the sub-division below\.$/i);
  });
  it("reports a survey eservices does not know", () => {
    expect(pickerNote("369", "2", okLive([], false))).toMatchObject({ tone: "confirm" });
  });
});

describe("<SubdivPicker>", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({ parcel: plot, facts: {} });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("starts with the map value and fetches nothing until asked", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<SubdivPicker p={plot} />);
    expect(document.querySelector(".sd-now").textContent).toBe("369/2");
    expect(screen.queryByText(/Use map value/)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("lists today's sub-divisions and a click sets the one used for every record", async () => {
    const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => okLive(["1", "2A", "2B"]) }));
    vi.stubGlobal("fetch", fetch);
    render(<SubdivPicker p={plot} />);
    fireEvent.click(screen.getByRole("button", { name: "Current list from eservices" }));
    fireEvent.click(await screen.findByRole("button", { name: "369/2B" }));
    expect(String(fetch.mock.calls[0][0])).toContain("/api/docs/patta/subdivisions?district=22&taluk=14&village=036&survey=369");
    expect(subFor(plot)).toBe("2B");
    expect(screen.getByRole("button", { name: "369/2B" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/369\/2B is listed on eservices today/).className).toContain("ok");
    expect(screen.getByText(/The map shows 369\/2 from the 2023–24 snapshot/)).toBeTruthy();
  });

  it("takes a sub-division typed in by hand and can go back to the map value", () => {
    render(<SubdivPicker p={plot} />);
    fireEvent.change(screen.getByLabelText("Not listed? Enter it"), { target: { value: " 2c " } });
    fireEvent.click(screen.getByRole("button", { name: "Use" }));
    expect(subFor(plot)).toBe("2C");
    expect(document.querySelector(".sd-now").textContent).toBe("369/2C");
    fireEvent.click(screen.getByRole("button", { name: "Use map value (2)" }));
    expect(subFor(plot)).toBe("2");
    expect(useStore.getState().getFacts(plot).subdiv_used).toBeUndefined();
  });

  it("rejects an entry that is not a sub-division", () => {
    render(<SubdivPicker p={plot} />);
    fireEvent.change(screen.getByLabelText("Not listed? Enter it"), { target: { value: "2-B" } });
    fireEvent.click(screen.getByRole("button", { name: "Use" }));
    expect(screen.getByRole("alert").textContent).toBe("Enter a sub-division such as 2, 2B or 1A2.");
    expect(subFor(plot)).toBe("2");
  });

  it("offers manual entry when eservices is limiting requests", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 429 })));
    render(<SubdivPicker p={plot} />);
    fireEvent.click(screen.getByRole("button", { name: "Current list from eservices" }));
    await waitFor(() => expect(screen.getByText(/limiting requests/)).toBeTruthy());
    expect(screen.getByLabelText("Not listed? Enter it")).toBeTruthy();
  });

  it("ignores a late answer for a plot that is no longer shown", async () => {
    let answer;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((r) => (answer = r))));
    const { rerender } = render(<SubdivPicker p={plot} />);
    fireEvent.click(screen.getByRole("button", { name: "Current list from eservices" }));
    const other = { ...plot, id: 8, survey_no: "370" };
    rerender(<SubdivPicker p={other} />);
    answer({ ok: true, status: 200, json: async () => okLive(["9"]) });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole("button", { name: "370/9" })).toBeNull();
  });
});

describe("report label", () => {
  it("uses the sub-division the records were fetched for", () => {
    expect(recordsLabel(plot, {})).toBe("369/2");
    expect(recordsLabel(plot, { subdiv_used: "2B" })).toBe("369/2B");
    expect(reportTitle(plot, { subdiv_used: "2B" })).toBe("Survey 369/2B, Vilathuppatti");
  });
});
