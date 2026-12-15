import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";

vi.mock("../report/openReport.js", () => ({ openReport: vi.fn() }));
const calls = [];
const COMPLEXES = [
  {
    value: "C1@9@N",
    name: "Magistrate Court, Keeranur",
    needs_establishment: false,
  },
  {
    value: "C2@13@N",
    name: "Combined Courts, Thirumayam",
    needs_establishment: false,
  },
];
const search = {
  source: "eCourts Services",
  source_url: "https://services.ecourts.gov.in/ecourtindia_v6/?p=casestatus/index",
  fetched_at: "2026-11-27T10:00:00+00:00",
  complex: "Combined Courts, Thirumayam",
  complex_value: "C2@13@N",
  party_name: "Ramasamy",
  year: "2019",
  case_status: "Pending",
  verdict: "pending_case",
  counts: { cases: 1 },
  cases: [
    {
      case: "O.S./214/2019",
      court: "Principal District Munsif Court, Thirumayam",
      petitioner: "R. RAMASAMY",
      respondent: "K. MUTHU",
      cnr: "TNPD130002142019",
      status: "Pending",
      next_hearing: "15-12-2026",
      match: {
        level: "high",
        reason: "Same name and father's name or initial",
        party: "R. Ramasamy",
        source: "Patta owner",
      },
    },
  ],
  truncated: false,
};
vi.mock("../lib/api.js", () => ({
  enc: encodeURIComponent,
  getJSON: vi.fn(),
  api: vi.fn(async (path, body) => {
    calls.push([path, body]);
    if (path === "/api/docs/status") return { reachable: true };
    if (path.endsWith("/start"))
      return {
        session_id: "S1",
        district: "Pudukkottai",
        complexes: COMPLEXES,
        complex: "C2@13@N",
        parties: [
          {
            name: "R. Ramasamy",
            father: "",
            source: "Patta owner",
            search_term: "Ramasamy",
          },
        ],
        captcha_image_base64: "AAA",
      };
    if (path.endsWith("/captcha"))
      return {
        status: "captcha",
        complex: body.complex,
        captcha_image_base64: "BBB",
      };
    if (path.endsWith("/search"))
      return body.captcha_text === "ABCD"
        ? { status: "done", captcha_image_base64: "DDD", search }
        : {
            status: "captcha_wrong",
            message: "eCourts did not accept the captcha. Type the new one.",
            captcha_image_base64: "CCC",
          };
    if (path.endsWith("/close")) return { status: "closed" };
    throw new Error("unexpected " + path);
  }),
}));
const { useStore } = await import("../store/useStore.js");
const { default: EcourtsDialog } = await import("./EcourtsDialog.jsx");

const parcel = {
  id: 7,
  district: "Pudukkottai",
  taluk: "Thirumayam",
  village: "V",
  survey_no: "12",
  subdiv: "",
};

describe("EcourtsDialog", () => {
  beforeEach(() => {
    calls.length = 0;
    localStorage.clear();
    useStore.setState({
      parcel,
      facts: { 7: { patta: { fields: { "Owner(s)": "R. Ramasamy" } } } },
      chain: null,
    });
  });

  it("starts with the record's parties, retries a wrong captcha, stores the search and closes the session", async () => {
    const { unmount } = render(<EcourtsDialog />);
    await waitFor(() => expect(document.getElementById("ecxCap")).toBeTruthy());
    expect(calls[1]).toEqual([
      "/api/docs/ecourts/start",
      {
        district: "Pudukkottai",
        taluk: "Thirumayam",
        parties: [{ name: "R. Ramasamy", father: "", source: "Patta owner" }],
      },
    ]);
    expect(document.getElementById("ecxComplex").value).toBe("C2@13@N");
    expect(document.getElementById("ecxName").value).toBe("Ramasamy");

    fireEvent.change(document.getElementById("ecxYear"), {
      target: { value: "2019" },
    });
    fireEvent.change(document.getElementById("ecxCapTxt"), {
      target: { value: "WRONG" },
    });
    fireEvent.click(document.getElementById("ecxGo"));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/did not accept the captcha/));
    expect(document.getElementById("ecxCap").getAttribute("src")).toBe("data:image/png;base64,CCC");

    fireEvent.change(document.getElementById("ecxCapTxt"), {
      target: { value: "ABCD" },
    });
    fireEvent.click(document.getElementById("ecxGo"));
    await waitFor(() => expect(document.querySelector("#ecxResult .loanbox.bad")).toBeTruthy());
    expect(calls.at(-1)[1]).toMatchObject({
      session_id: "S1",
      complex: "C2@13@N",
      party_name: "Ramasamy",
      year: "2019",
    });
    expect(screen.getByText("Likely the same person")).toBeTruthy();
    const f = useStore.getState().getFacts(parcel).ecourts;
    expect(f.fetchedAt).toBe(search.fetched_at);
    expect(f.searches).toHaveLength(1);

    fireEvent.change(document.getElementById("ecxComplex"), {
      target: { value: "C1@9@N" },
    });
    await waitFor(() =>
      expect(document.getElementById("ecxCap").getAttribute("src")).toBe("data:image/png;base64,BBB"),
    );
    expect(calls.at(-1)).toEqual(["/api/docs/ecourts/captcha", { session_id: "S1", complex: "C1@9@N" }]);

    unmount();
    expect(calls.at(-1)).toEqual(["/api/docs/ecourts/close", { session_id: "S1" }]);
  });
});
