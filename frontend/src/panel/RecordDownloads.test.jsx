import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import RecordDownloads from "./RecordDownloads.jsx";
import { downloadable } from "./recordDownloads.js";
import { FILE_GONE, recordHtml, saveFile } from "../lib/download.js";

const plot = { id: 3, village: "Kovur", survey_no: "374", subdiv: "2" };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("downloadable", () => {
  it("lists only the records this plot has, patta first", () => {
    expect(downloadable({})).toEqual([]);
    const d = downloadable({
      ec: { download_url: "/e" },
      fmb: { pdf_url: "/f" },
      patta: { view_url: "/api/docs/tngis/file/patta_1.png" },
      areg: {},
    });
    expect(d.map((x) => [x.id, x.url])).toEqual([
      ["patta", "/api/docs/tngis/file/patta_1.png"],
      ["fmb", "/f"],
      ["ec", "/e"],
    ]);
  });
  it("prefers the portal PDF over the TNGIS view", () => {
    expect(downloadable({ patta: { pdf_url: "/p", view_url: "/v" } })[0].url).toBe("/p");
  });
  it("offers the details of a patta read without a file", () => {
    const [d] = downloadable({ patta: { fields: { "Patta No": "112" }, rows: [] } });
    expect(d.url).toBeUndefined();
    expect(d.html).toContain("Patta No");
  });
  it("skips an empty patta", () => {
    expect(downloadable({ patta: { fields: {}, rows: [] } })).toEqual([]);
  });
});

describe("recordHtml", () => {
  it("escapes the values and keeps array and object rows", () => {
    const h = recordHtml({ Owner: "<b>Ravi</b>" }, [["1", "374/2", "0.12.5"], ["only", "two"]]);
    expect(h).toContain("&lt;b&gt;Ravi&lt;/b&gt;");
    expect(h).toContain("<td>374/2</td>");
    expect(h).not.toContain("only");
    expect(recordHtml({}, [{ Survey: "374", Extent: "1.2" }])).toContain("<th>Survey</th><th>Extent</th>");
    expect(recordHtml()).toBe("");
  });
});

describe("saveFile", () => {
  it("names the file after the record and the type the server sent", async () => {
    const blob = new Blob(["x"], { type: "image/png" });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, blob: async () => blob })));
    URL.createObjectURL = vi.fn(() => "blob:1");
    URL.revokeObjectURL = vi.fn();
    let name = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
      name = this.download;
    });
    await saveFile("/api/docs/tngis/file/patta_1.png", "Patta, survey 374/2, Kovur");
    expect(name).toBe("Patta_survey-374-2_Kovur.png");
  });
  it("says the file has gone, or to try again on a server error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404 })));
    await expect(saveFile("/x", "Patta")).rejects.toThrow(FILE_GONE);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 502 })));
    await expect(saveFile("/x", "Patta")).rejects.toThrow("HTTP 502");
  });
});

describe("RecordDownloads", () => {
  it("renders nothing before a record is fetched", () => {
    const { container } = render(<RecordDownloads p={plot} facts={{}} />);
    expect(container.innerHTML).toBe("");
  });
  it("shows a button per record and an error when the download fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404 })));
    render(<RecordDownloads p={plot} facts={{ patta: { pdf_url: "/api/docs/patta/download/s1" }, ec: { download_url: "/e" } }} />);
    expect(screen.getByText("Download records")).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Patta / Chitta", "EC"]);
    fireEvent.click(screen.getByText("Patta / Chitta"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(FILE_GONE));
    expect(fetch).toHaveBeenCalledWith("/api/docs/patta/download/s1");
  });
});
