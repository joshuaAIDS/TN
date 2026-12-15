import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { AP_SALE_DEED, isAP, isMultiState, plotIsAP, stateName, subdistrictLabel } from "./lib/stateConfig.js";
import { useStore } from "./store/useStore.js";
import { resetSaleDeedRates } from "./tools/saleDeedRates.js";
import ToolsDialog from "./docs/ToolsDialog.jsx";
import UploadDialog from "./docs/UploadDialog.jsx";
import ApPortalDialog from "./docs/ApPortalDialog.jsx";
import TngisBadge from "./docs/TngisBadge.jsx";
import PlotPanel from "./panel/PlotPanel.jsx";
import { PattaCard } from "./report/page/cards/PattaCard.jsx";
import { EcBody } from "./report/page/cards/EcBody.jsx";
import { GvBody } from "./report/bodies/GvBody.jsx";

const AP_META = {
  state: "AP",
  state_name: "Andhra Pradesh",
  subdistrict_label: "Mandal",
  bbox: [76.7, 12.6, 84.8, 19.2],
};

beforeEach(() => {
  useStore.setState({ meta: {}, parcel: null, dialog: null });
  resetSaleDeedRates();
});

afterEach(() => {
  cleanup();
});

describe("Andhra Pradesh stateConfig & UI integration", () => {
  it("reports AP labels and default 6.5% + 1% sale deed rates", () => {
    expect(isAP({})).toBe(false);
    expect(isAP(AP_META)).toBe(true);
    expect(stateName({})).toBe("Tamil Nadu");
    expect(stateName(AP_META)).toBe("Andhra Pradesh");
    expect(subdistrictLabel({})).toBe("Taluk");
    expect(subdistrictLabel(AP_META)).toBe("Mandal");
    expect(AP_SALE_DEED.stampDutyPct).toBe(6.5);
    expect(AP_SALE_DEED.registrationFeePct).toBe(1.0);
  });

  it("renders AP stamp duty calculator copy and rates when meta.state === 'AP'", () => {
    useStore.setState({ meta: AP_META });
    render(<ToolsDialog />);
    expect(document.body.textContent).toContain("Sale deed charges in Andhra Pradesh");
    cleanup();
    render(<ToolsDialog tool="stamp" />);
    expect(document.body.textContent).toContain("6.5% stamp duty + 1% registration fee");
  });

  it("renders AP portal wording on report cards when p.state === 'AP'", () => {
    const plot = { state: "AP", survey_no: "101", village: "Guntur", taluk: "Tenali", district: "Guntur" };
    render(<PattaCard p={plot} f={{}} c={{ status: "not_checked" }} />);
    expect(document.body.textContent).toContain("1-B / Adangal (ROR)");
    expect(document.body.textContent).toContain("meebhoomi.ap.gov.in");
    cleanup();

    render(<GvBody p={plot} f={{}} />);
    expect(document.body.textContent).toContain("registration.ap.gov.in");
    cleanup();

    render(<EcBody p={plot} ec={{ nil: true, survey: "101", from: "2020-01-01", to: "2026-01-01" }} L={{}} />);
    expect(document.body.textContent).toContain("registration.ec.ap.gov.in");
    expect(document.body.textContent).toContain("IGRS AP returned");
  });

  it("suppresses TngisBadge and hides TN-only TASMAC/flood boxes on AP plots", () => {
    useStore.setState({
      meta: AP_META,
      tngis: { configured: true, loggedIn: false },
      parcel: {
        id: 1,
        state: "AP",
        district: "Guntur",
        taluk: "Guntur",
        village: "Guntur (R)",
        lgd: "590243",
        survey_no: "654A",
        subdiv: "",
        centroid: [16.2967, 80.4742],
        area_sqm: 7695.8,
        neighbours: [],
        soil: {
          status: "ok",
          group: "Vertisols",
          common: "Black cotton soil",
          tamil: "",
          risk: "high",
          texture: "Clay",
          clay_pct: 45,
          sand_pct: 25,
          silt_pct: 30,
          depth: "30–60 cm",
          distance_m: 0,
          source: "SoilGrids",
        },
        groundwater: { status: "ok", avg_depth_m: 8.5, band: "moderate", wells: [], source: "CGWB" },
        water: { status: "clear", source: "OSM" },
        nearby: { status: "clear", places: {}, warnings: [], source: "OSM" },
        tasmac: { status: "not_loaded" },
        flood: { status: "not_loaded" },
      },
      pin: { lat: 16.2967, lng: 80.4742 },
      facts: {},
    });

    const badge = render(<TngisBadge />);
    expect(badge.container.innerHTML).toBe("");
    cleanup();

    render(<PlotPanel />);
    expect(document.getElementById("box-tasmac")).toBeNull();
    expect(document.getElementById("box-flood")).toBeNull();
    expect(document.getElementById("box-soil")).toBeTruthy();
    expect(document.getElementById("box-soil").textContent).toContain("Black cotton soil (Vertisols)");
    expect(document.getElementById("box-gw")).toBeTruthy();
    expect(document.getElementById("box-water")).toBeTruthy();
    expect(document.getElementById("box-nearby")).toBeTruthy();
  });

  it("Tools FindSro passes district fallback and Upload 1-B hands off to apPortal in AP mode", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ sros: [{ label: "CHITTOOR(R.O)(1011)", name: "CHITTOOR(R.O)", code: "1011" }], total: 297 }),
    });
    useStore.setState({ meta: AP_META, parcel: null, dialog: null });
    render(<ToolsDialog tool="sro" />);
    fireEvent.change(document.getElementById("sroVillage"), { target: { value: "Valmikipuram" } });
    fireEvent.change(document.getElementById("sroDistrict"), { target: { value: "Chittoor" } });
    fireEvent.click(document.getElementById("sroGo"));
    await waitFor(() => expect(document.getElementById("sroRes")).toBeTruthy());
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes("district=Chittoor"))).toBe(true);
    cleanup();

    render(<UploadDialog fromHeader />);
    expect(document.body.textContent).toContain("Upload an EC, 1-B or Adangal");
    expect(document.body.textContent).toContain("1-B / Adangal");
    cleanup();

    render(<ApPortalDialog tab="ec" />);
    expect(document.body.textContent).toContain("Andhra Pradesh land records");
    await waitFor(() => expect(document.querySelector("select option")?.textContent).toContain("CHITTOOR"));
    fetchSpy.mockRestore();
  });

  it("supports combined TN + AP (ALL) mode across stateConfig, Home, Tools, and PlotPanel", () => {
    const ALL_META = {
      state: "ALL",
      state_name: "Tamil Nadu & Andhra Pradesh",
      states: ["TN", "AP"],
      districts: [
        { code: "568", name: "Chennai", state: "TN", bbox: [80.1, 12.9, 80.3, 13.2] },
        { code: "506", name: "Guntur", state: "AP", bbox: [79.4, 15.7, 80.9, 16.8] },
      ],
      parcels: 10084558,
      villages: 32898,
    };
    expect(isMultiState(ALL_META)).toBe(true);
    expect(isAP(ALL_META)).toBe(false);
    expect(stateName(ALL_META)).toBe("Tamil Nadu & Andhra Pradesh");
    expect(plotIsAP({ state: "AP" }, ALL_META)).toBe(true);
    expect(plotIsAP({ state: "TN" }, ALL_META)).toBe(false);
    expect(subdistrictLabel(ALL_META, { state: "AP" })).toBe("Mandal");
    expect(subdistrictLabel(ALL_META, { state: "TN" })).toBe("Taluk");

    useStore.setState({ meta: ALL_META, parcel: null, dialog: null });
    render(<ToolsDialog />);
    expect(document.body.textContent).toContain("Sale deed charges in TN & AP");
    expect(document.body.textContent).toContain("Owner from Patta (TN) or 1-B / Adangal (AP)");
    cleanup();

    render(<ToolsDialog tool="stamp" />);
    expect(document.querySelectorAll('input[name="tlState"]')).toHaveLength(2);
    cleanup();

    render(<ToolsDialog tool="glossary" />);
    fireEvent.change(document.getElementById("glQ"), { target: { value: "22-A" } });
    expect(document.getElementById("glList").textContent).toContain("Section 22-A");
    cleanup();

    useStore.setState({
      meta: ALL_META,
      parcel: {
        id: 2,
        state: "AP",
        district: "Guntur",
        taluk: "Tenali",
        village: "Pasumarru",
        lgd: "590195",
        survey_no: "498",
        subdiv: "",
        centroid: [16.1, 80.2],
        area_sqm: 1000,
        neighbours: [],
        soil: { status: "not_loaded" },
        groundwater: { status: "not_loaded" },
        water: { status: "clear" },
        nearby: { status: "clear", places: {}, warnings: [] },
        tasmac: { status: "not_loaded" },
        flood: { status: "not_loaded" },
      },
      pin: { lat: 16.1, lng: 80.2 },
      facts: {},
    });
    render(<PlotPanel />);
    expect(document.body.textContent).toContain("Mandal");
    expect(document.getElementById("actApEC")).toBeTruthy();
    expect(document.getElementById("box-tasmac")).toBeNull();
    expect(document.getElementById("box-flood")).toBeNull();
  });
});
