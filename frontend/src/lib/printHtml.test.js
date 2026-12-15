import { describe, it, expect, vi, afterEach } from "vitest";
import { printHtml } from "./download.js";

// jsdom cannot print: catch each hidden iframe as it is added and give its window a print() spy.
function catchFrames() {
  const frames = [];
  const real = document.body.appendChild.bind(document.body);
  vi.spyOn(document.body, "appendChild").mockImplementation((el) => {
    const r = real(el);
    if (el.tagName === "IFRAME") {
      el.contentWindow.print = vi.fn();
      frames.push(el);
    }
    return r;
  });
  return frames;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.title = "";
  document.querySelectorAll("iframe").forEach((f) => f.remove());
});

describe("printHtml: 'Save these details as PDF'", () => {
  it("prints the record on its own page in a hidden frame", () => {
    const frames = catchFrames();
    printHtml("Patta, survey 12, Kovur", "<table><tr><th>Owner</th><td>Ravi</td></tr></table>");
    expect(frames).toHaveLength(1);
    const fr = frames[0];
    expect(fr.style.visibility).toBe("hidden");
    expect(fr.getAttribute("aria-hidden")).toBe("true");
    const d = fr.contentDocument;
    expect(d.title).toBe("Patta, survey 12, Kovur");
    expect(d.querySelector("h1").textContent).toBe("Patta, survey 12, Kovur");
    expect(d.querySelector("td").textContent).toBe("Ravi");
    expect(d.querySelector(".sub").textContent).toMatch(/^Saved from PlotChoice on /);
    expect(fr.contentWindow.print).toHaveBeenCalledTimes(1);
  });

  it("escapes the title", () => {
    const frames = catchFrames();
    printHtml('<img src=x onerror="alert(1)">', "");
    const d = frames[0].contentDocument;
    expect(d.querySelector("h1 img")).toBeNull();
    expect(d.querySelector("h1").textContent).toBe('<img src=x onerror="alert(1)">');
  });

  it("uses the record's name for the PDF, then restores the tab title and removes the frame", async () => {
    document.title = "PlotChoice map";
    const frames = catchFrames();
    printHtml("FMB sketch, survey 7", "<p>x</p>");
    expect(document.title).toBe("FMB sketch, survey 7"); // Chrome suggests this as the file name
    frames[0].contentWindow.dispatchEvent(new Event("afterprint"));
    expect(document.title).toBe("PlotChoice map");
    await new Promise((r) => setTimeout(r, 5));
    expect(frames[0].isConnected).toBe(false);
    frames[0].contentWindow?.dispatchEvent?.(new Event("afterprint")); // a second event changes nothing
    expect(document.title).toBe("PlotChoice map");
  });
});
