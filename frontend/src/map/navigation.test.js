import { describe, it, expect, vi, beforeEach } from "vitest";
import { goTo, showParcel } from "./navigation.js";
import { DS } from "../lib/dataSource.js";
import { useStore } from "../store/useStore.js";

const p = { id: 3, centroid: [10.5, 78.6], survey_no: "12", district: "D", taluk: "T", village: "V" };

describe("goTo", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useStore.setState({ parcel: null, hint: "", mapApi: { flyTo: vi.fn() }, facts: {} });
  });

  it("flies to the plot (centroid is [lat, lng]) and selects it", async () => {
    vi.spyOn(DS, "findParcel").mockResolvedValue(p);
    expect(await goTo("V1", "12")).toBe(p);
    expect(useStore.getState().mapApi.flyTo).toHaveBeenCalledWith({ center: [78.6, 10.5], zoom: 17.5 });
    expect(useStore.getState().pin).toEqual({ lng: 78.6, lat: 10.5 });
  });

  it("says when the survey is not in the village", async () => {
    vi.spyOn(DS, "findParcel").mockResolvedValue(null);
    expect(await goTo("V1", "99")).toBeNull();
    expect(useStore.getState().hint).toBe("Survey 99 is not in this village.");
  });

  it("a network error resolves to null with a hint instead of an unhandled rejection", async () => {
    vi.spyOn(DS, "findParcel").mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await goTo("V1", "12")).toBeNull();
    expect(useStore.getState().hint).toBe("The map server is not responding. Try again.");
  });

  it("showParcel works without a map", () => {
    useStore.setState({ mapApi: null });
    showParcel(p);
    expect(useStore.getState().parcel).toBe(p);
  });
});
