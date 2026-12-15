import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { checkEservices, liveLine, parentNotice, sourceLine, splitSurvey } from "./surveyNotice.js";
import SurveyNotice from "./SurveyNotice.jsx";

const rev = { district: "22", taluk: "14", village: "036" };
const parcel = { id: 7, requested: "148/1A2", shown: "148/1", rev_codes: rev };
const reply = (status, body = {}) => ({ status, ok: status < 400, json: async () => body });
const listed = { known: true, subdivisions: ["1A1", "1A2", "1B"], source: "eservices.tn.gov.in", fetched_at: "2026-11-27T07:10:00+00:00" };

afterEach(() => vi.unstubAllGlobals());

describe("parent survey wording", () => {
  it("names the survey asked for, the snapshot and the parent shown", () => {
    expect(parentNotice(parcel)).toBe(
      "Survey 148/1A2 is not in the map data (TNGIS, 2023–24). Showing parent survey 148/1. " +
        "Records are fetched for 148/1A2; the FMB sketch gives its current boundary.",
    );
  });
  it("splits base and sub-division", () => {
    expect(splitSurvey("148/1A2")).toEqual({ base: "148", sub: "1A2" });
    expect(splitSurvey("148")).toEqual({ base: "148", sub: "" });
  });
});

describe("liveLine", () => {
  it("lists what eservices shows today", () => {
    expect(liveLine("148/1A2", { state: "ok", ...listed })).toBe("Listed on eservices today: 1A1, 1A2, 1B.");
  });
  it("says when the sub-division asked for is not among them", () => {
    expect(liveLine("148/1C", { state: "ok", ...listed })).toBe(
      "148/1C is not listed on eservices. Listed on eservices today: 1A1, 1A2, 1B.",
    );
  });
  it("unknown survey, rate limit, fetcher down and missing codes", () => {
    expect(liveLine("148/1A2", { state: "ok", known: false, subdivisions: [] })).toBe("Not listed on eservices.");
    expect(liveLine("148/1A2", { state: "rate_limited" })).toMatch(/limiting requests/);
    expect(liveLine("148/1A2", { state: "fetcher_down" })).toMatch(/document service is not running/);
    expect(liveLine("148/1A2", { state: "no_codes" })).toBe("");
  });
  it("names the source and the time", () => {
    expect(sourceLine(listed)).toMatch(/^eservices\.tn\.gov\.in, checked /);
  });
});

describe("checkEservices", () => {
  it("asks the fetcher for the base survey with the map's revenue codes", async () => {
    const f = vi.fn(async () => reply(200, listed));
    expect(await checkEservices(rev, "148/1A2", f)).toEqual({ state: "ok", ...listed });
    expect(f).toHaveBeenCalledWith("/api/docs/patta/subdivisions?district=22&taluk=14&village=036&survey=148");
  });
  it("maps 429, 503, other errors and network failure", async () => {
    expect((await checkEservices(rev, "148", async () => reply(429))).state).toBe("rate_limited");
    expect((await checkEservices(rev, "148", async () => reply(503))).state).toBe("fetcher_down");
    expect((await checkEservices(rev, "148", async () => reply(502))).state).toBe("failed");
    const down = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect((await checkEservices(rev, "148", down)).state).toBe("fetcher_down");
  });
  it("skips the call without revenue codes", async () => {
    const f = vi.fn();
    expect(await checkEservices({}, "148", f)).toEqual({ state: "no_codes" });
    expect(f).not.toHaveBeenCalled();
  });
});

describe("<SurveyNotice>", () => {
  it("shows the notice, then the live eservices list, and can be dismissed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply(200, listed)));
    const onClose = vi.fn();
    render(<SurveyNotice parcel={parcel} onClose={onClose} />);
    expect(screen.getByText(/Showing parent survey 148\/1\./)).toBeTruthy();
    expect(screen.getByText(/Checking eservices/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Listed on eservices today: 1A1, 1A2, 1B.")).toBeTruthy());
    fireEvent.click(screen.getByLabelText("Dismiss"));
    expect(onClose).toHaveBeenCalled();
  });
});
