import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor, fireEvent } from "@testing-library/react";

vi.mock("../report/openReport.js", () => ({ openReport: vi.fn() }));
const fills = [];
const otps = [];
vi.mock("../lib/api.js", () => ({
  enc: encodeURIComponent,
  getJSON: vi.fn(),
  api: vi.fn(async (path, body) => {
    if (path === "/api/docs/status") return { reachable: true };
    if (path.endsWith("/start-search")) return new Promise((resolve) => fills.push({ body, resolve }));
    if (path.endsWith("/send-otp")) {
      otps.push(body);
      return { otp_confirmed: true };
    }
    throw new Error("unexpected " + path);
  }),
}));
const { useStore } = await import("../store/useStore.js");
const { default: EservicesDialog } = await import("./EservicesDialog.jsx");

const parcel = { id: 8, district: "D", taluk: "T", village: "V", survey_no: "12", subdiv: "", rev_codes: {} };

describe("EservicesDialog background fill", () => {
  beforeEach(() => {
    fills.length = 0;
    otps.length = 0;
    localStorage.clear();
    useStore.setState({ parcel, facts: {}, chain: null });
  });

  it("a fill started for an older sub-division cannot replace the session of the newer one", async () => {
    render(<EservicesDialog kind="fmb" />);
    await waitFor(() => expect(fills).toHaveLength(1));
    const sub = document.getElementById("xSub");
    fireEvent.focus(sub);
    fireEvent.change(sub, { target: { value: "2" } });
    fireEvent.blur(sub);
    await waitFor(() => expect(fills).toHaveLength(2));
    expect(fills[1].body.subdiv_no).toBe("2");
    fills[1].resolve({ session_id: "NEW" });
    fills[0].resolve({ session_id: "OLD" });
    await waitFor(() => expect(document.getElementById("docStatus").textContent).toMatch(/form is filled/));
    fireEvent.change(document.getElementById("xM"), { target: { value: "9876543210" } });
    fireEvent.click(document.getElementById("xGo"));
    await waitFor(() => expect(otps).toHaveLength(1));
    expect(otps[0].session_id).toBe("NEW");
  });
});
