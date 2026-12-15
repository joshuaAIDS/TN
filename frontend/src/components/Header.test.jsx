import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";

const hit = { id: 9, match: "parent", requested: "148/1A2", shown: "148/1", rev_codes: {} };
vi.mock("../lib/dataSource.js", async (orig) => ({
  ...(await orig()),
  DS: { searchVillages: vi.fn(async () => [{ code: "V1", name: "Vilathuppatti", lng: 78, lat: 10 }]) },
}));
vi.mock("../map/navigation.js", () => ({
  goTo: vi.fn(async () => {
    useStore.setState({ parcel: hit });
    return hit;
  }),
}));
const { useStore } = await import("../store/useStore.js");
const { DS } = await import("../lib/dataSource.js");
const { default: Header } = await import("./Header.jsx");

async function search(survey) {
  fireEvent.change(screen.getByLabelText("Village"), { target: { value: "Vila" } });
  fireEvent.click(await screen.findByText("Vilathuppatti"));
  fireEvent.change(screen.getByLabelText("Survey number"), { target: { value: survey } });
  fireEvent.click(screen.getByText("Find"));
}

describe("Header search", () => {
  it("clearing the box closes the list even when an earlier search answers late", async () => {
    vi.useFakeTimers();
    let answer;
    DS.searchVillages.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    render(<Header />);
    const box = screen.getByLabelText("Village");
    fireEvent.change(box, { target: { value: "Vila" } });
    await vi.advanceTimersByTimeAsync(250);
    fireEvent.change(box, { target: { value: "V" } });
    await vi.advanceTimersByTimeAsync(250);
    answer([{ code: "V1", name: "Vilathuppatti", lng: 78, lat: 10 }]);
    await vi.advanceTimersByTimeAsync(0);
    vi.useRealTimers();
    expect(screen.queryByText("Vilathuppatti")).toBeNull();
  });

  it("villages in the list are buttons", async () => {
    render(<Header />);
    fireEvent.change(screen.getByLabelText("Village"), { target: { value: "Vila" } });
    expect((await screen.findByText("Vilathuppatti")).closest("button")).toBeTruthy();
  });

  beforeEach(() => {
    cleanup();
    useStore.setState({ parcel: null, meta: null });
  });

  it("explains a parent-survey match and hides it once another plot is selected", async () => {
    render(<Header />);
    await search("148/1A2");
    await waitFor(() => expect(screen.getByText(/Survey 148\/1A2 is not in the map data/)).toBeTruthy());
    expect(useStore.getState().getFacts(hit).subdiv_used).toBe("1A2");
    useStore.setState({ parcel: { id: 10 } });
    await waitFor(() => expect(screen.queryByText(/is not in the map data/)).toBeNull());
  });
});
