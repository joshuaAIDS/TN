import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";

vi.mock("../report/openReport.js", () => ({ openReport: vi.fn() }));
const calls = [];
vi.mock("../lib/api.js", () => ({
  enc: encodeURIComponent,
  getJSON: vi.fn(),
  api: vi.fn(async (path, body) => {
    calls.push([path, body]);
    if (path === "/api/docs/status") return { reachable: true };
    if (path.endsWith("/start-search")) return { session_id: "S1" };
    if (path.endsWith("/send-otp")) return { otp_confirmed: true };
    if (path.endsWith("/submit-otp"))
      return { status: "success", land: { verdict: "private" }, fields: { A: "1" }, rows: [] };
    throw new Error("unexpected " + path);
  }),
}));
const { useStore } = await import("../store/useStore.js");
const { default: EservicesDialog } = await import("./EservicesDialog.jsx");

const parcel = {
  id: 5,
  district: "D",
  taluk: "T",
  village: "V",
  survey_no: "12",
  subdiv: "",
  rev_codes: { district: "1", taluk: "2", village: "3" },
};

describe("EservicesDialog (areg)", () => {
  beforeEach(() => {
    calls.length = 0;
    localStorage.clear();
    useStore.setState({ parcel, facts: {}, chain: null });
  });
  it("fills the form, sends the OTP, saves the areg fact and shows the result", async () => {
    render(<EservicesDialog kind="areg" />);
    expect(screen.getByText("A-Register: land type")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/eservices form is filled/));
    expect(calls[1][0]).toBe("/api/docs/areg/start-search");
    expect(calls[1][1]).toMatchObject({ survey_no: "12", sub_division: "-", district_code: "1" });

    fireEvent.change(document.getElementById("xM"), { target: { value: "9876543210" } });
    fireEvent.click(document.getElementById("xGo"));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/OTP requested for 98••••••10/));
    expect(document.getElementById("xGo").textContent).toBe("Resend OTP");
    expect(localStorage.getItem("lv_mobile")).toBe("9876543210");

    fireEvent.change(document.getElementById("xOtp"), { target: { value: "123456" } });
    fireEvent.click(document.getElementById("xOtpGo"));
    await waitFor(() => expect(document.querySelector("#xResult .loanbox.good")).toBeTruthy());
    const f = useStore.getState().getFacts(parcel);
    expect(f.areg.land).toEqual({ verdict: "private" });
    expect(f.areg.fields).toEqual({ A: "1" });
  });
});
