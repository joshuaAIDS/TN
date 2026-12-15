import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";

configure({ asyncUtilTimeout: 5000 });

const calls = [];
let responses = {};
vi.mock("../lib/api.js", async (orig) => ({
  ...(await orig()),
  api: vi.fn(async (path, body) => {
    calls.push([path, body]);
    const key = Object.keys(responses).find((k) => path.startsWith(k));
    if (!key) throw new Error("no mock for " + path);
    const r = responses[key];
    return typeof r === "function" ? r(path, body) : r;
  }),
}));
const advance = vi.fn();
vi.mock("./chain.js", async (orig) => ({ ...(await orig()), advance: (...a) => advance(...a) }));
const openReport = vi.fn();
vi.mock("../report/openReport.js", () => ({ openReport: (...a) => openReport(...a) }));

import { useStore } from "../store/useStore.js";
import EcDialog from "./EcDialog.jsx";

const parcel = {
  id: 7,
  village: "Ilupur",
  taluk: "Ilupur",
  district: "Pudukkottai",
  survey_no: "12",
  subdiv: "",
};
const H = {
  z1: { label: "Zone 1", districts: { d1: { label: "Pudukkottai", sros: { s1: { label: "Ilupur" } } } } },
};
const match = {
  zone_code: "z1",
  district_code: "d1",
  sro_code: "s1",
  village_code: "v1",
  village: "Ilupur",
  sro: "Ilupur",
  district: "Pudukkottai",
  score: 1,
  in_hint_district: true,
};
const base = () => ({
  "/api/docs/status": { reachable: true },
  "/api/docs/ec/hierarchy": H,
  "/api/docs/ec/find-village": { matches: [match] },
  "/api/docs/ec/villages": { v1: { label: "Ilupur" } },
  "/api/docs/ec/start-search": { session_id: "S", captcha_image_base64: "AAA" },
});

beforeEach(() => {
  calls.length = 0;
  advance.mockClear();
  openReport.mockClear();
  localStorage.clear();
  useStore.setState({ parcel, facts: { 7: {} }, chain: null, dialog: { kind: "ec", props: {}, n: 1 } });
});
afterEach(cleanup);

describe("EcDialog", () => {
  it("auto-picks the SRO, starts the search, stores a nil EC and advances the chain", async () => {
    responses = {
      ...base(),
      "/api/docs/ec/submit-captcha": { status: "success", nil: true, message: "No docs", ec_start_date: "2000-01-01" },
    };
    useStore.setState({ chain: { steps: ["ec", "tngis"], i: 0 } });
    render(<EcDialog forReport />);
    expect(screen.getByText("Land report · step 1 of 2 · EC")).toBeTruthy();

    await waitFor(() => expect(screen.getByAltText("Captcha image")).toBeTruthy());
    expect(screen.getByLabelText("Zone").className).toBe("auto");
    expect(screen.getByLabelText("Village").value).toBe("0");
    const start = calls.find(([u]) => u === "/api/docs/ec/start-search")[1];
    expect(start).toMatchObject({ zone_code: "z1", sro_code: "s1", village_code: "v1", survey_no: "12", sub_division: "" });
    expect(screen.getByText("Type the characters shown in the image.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Captcha"), { target: { value: "abc" } });
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(screen.getByText("Nil EC")).toBeTruthy());
    const F = useStore.getState().getFacts(parcel);
    expect(F.ec).toMatchObject({ nil: true, sro: "Ilupur", reg_village: "Ilupur", from: "2000-01-01", survey: "12" });
    expect(F.loans.method).toBe("nil EC");
    expect(F.subdiv_used).toBeUndefined();
    expect(screen.getByText("Search again")).toBeTruthy();

    await waitFor(() => expect(advance).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(openReport).not.toHaveBeenCalled();
  }, 10000);

  it("the pending advance is cancelled when the dialog closes", async () => {
    responses = {
      ...base(),
      "/api/docs/ec/submit-captcha": { status: "success", nil: true, message: "No docs" },
    };
    useStore.setState({ chain: { steps: ["ec", "tngis"], i: 0 } });
    const { unmount } = render(<EcDialog forReport />);
    await waitFor(() => expect(screen.getByAltText("Captcha image")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Captcha"), { target: { value: "abc" } });
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(screen.getByText("Nil EC")).toBeTruthy());
    unmount();
    await new Promise((r) => setTimeout(r, 2800));
    expect(advance).not.toHaveBeenCalled();
    expect(openReport).not.toHaveBeenCalled();
  }, 10000);

  it("shows and stores the parent surveys the portal added to the search", async () => {
    responses = {
      ...base(),
      "/api/docs/ec/start-search": { session_id: "S", captcha_image_base64: "AAA", parent_surveys: ["12/1", "12"] },
      "/api/docs/ec/submit-captcha": { status: "success", nil: true, message: "No docs" },
    };
    render(<EcDialog />);
    await waitFor(() => expect(screen.getByAltText("Captcha image")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Captcha"), { target: { value: "abc" } });
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(screen.getByText("Searched with parent surveys 12/1, 12")).toBeTruthy());
    expect(useStore.getState().getFacts(parcel).ec.parent_surveys).toEqual(["12/1", "12"]);
  }, 10000);

  it("PDF result: loan check goes to the store; no chain opens the report", async () => {
    responses = {
      ...base(),
      "/api/docs/ec/submit-captcha": { status: "success", pdf: true, download_url: "/api/docs/ec/download/x" },
      "/api/docs/ec/loans/x": {
        verdict: "1 open loan",
        open_loans: 1,
        method: "rules",
        loans: [{ doc_no: "5/2020", date: "d", nature: "Mortgage", claimant: "Bank", amount: "10", status: "open" }],
      },
    };
    render(<EcDialog forReport />);
    await waitFor(() => expect(screen.getByAltText("Captcha image")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Captcha"), { target: { value: "abc" } });
    fireEvent.keyDown(screen.getByLabelText("Captcha"), { key: "Enter" });
    await waitFor(() => expect(screen.getByText("1 open loan")).toBeTruthy());
    expect(screen.getByText("OPEN")).toBeTruthy();
    expect(screen.getByText("Download EC PDF").getAttribute("download")).toBe("EC_Ilupur_S12.pdf");
    expect(useStore.getState().getFacts(parcel).loans.open_loans).toBe(1);
    await waitFor(() => expect(openReport).toHaveBeenCalledWith({ force: true }), { timeout: 3000 });
    expect(useStore.getState().dialog).toBeNull();
  }, 10000);

  it("off-map plot: facts stay out of the store and go to onFacts / the report", async () => {
    responses = {
      ...base(),
      "/api/docs/ec/submit-captcha": { status: "success", nil: true, message: "No docs" },
    };
    const onFacts = vi.fn();
    const off = { ...parcel, id: null, geometry: null };
    render(<EcDialog forReport parcel={off} facts={{ patta: { x: 1 } }} onFacts={onFacts} />);
    expect(screen.getByText("Land report")).toBeTruthy();
    await waitFor(() => expect(screen.getByAltText("Captcha image")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Captcha"), { target: { value: "abc" } });
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(screen.getByText("Nil EC")).toBeTruthy());
    const facts = onFacts.mock.calls.at(-1)[0];
    expect(facts.patta).toEqual({ x: 1 });
    expect(facts.ec.nil).toBe(true);
    expect(facts.loans.open_loans).toBe(0);
    expect(useStore.getState().facts[null]).toBeUndefined();
    await waitFor(() => expect(openReport).toHaveBeenCalledWith({ force: true, parcel: off, facts }), { timeout: 5000 });
    expect(advance).not.toHaveBeenCalled();
  }, 10000);

  it("too many entries: shows the options and lets the user shorten the period", async () => {
    responses = {
      ...base(),
      "/api/docs/ec/submit-captcha": { status: "too_many", message: "over 200" },
    };
    render(<EcDialog />);
    await waitFor(() => expect(screen.getByAltText("Captcha image")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Captcha"), { target: { value: "abc" } });
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(screen.getByText("This EC is too big to show on screen")).toBeTruthy());
    expect(screen.getByText("Add the sub-division")).toBeTruthy();
    fireEvent.click(screen.getByText("Set the last 13 years"));
    expect(screen.getByText(/Period set to the last 13 years/)).toBeTruthy();
    const d = new Date();
    d.setFullYear(d.getFullYear() - 13);
    const pad = (n) => String(n).padStart(2, "0");
    // local date, as the date input shows it (toISOString would give the UTC day around midnight)
    expect(screen.getByLabelText("From").value).toBe(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  }, 10000);

  it("no exact SRO match: guesses by name, offers alternatives, does not auto-start", async () => {
    responses = {
      ...base(),
      "/api/docs/ec/find-village": { matches: [{ ...match, score: 0.8, village: "Ilupur Pudur" }] },
    };
    render(<EcDialog />);
    await waitFor(() => expect(screen.getByText(/Couldn't find this village/)).toBeTruthy());
    expect(screen.getByText(/Ilupur Pudur · Ilupur SRO/)).toBeTruthy();
    expect(screen.getByLabelText("Registration district").className).toBe("auto");
    expect(calls.some(([u]) => u === "/api/docs/ec/start-search")).toBe(false);
  }, 10000);
});
