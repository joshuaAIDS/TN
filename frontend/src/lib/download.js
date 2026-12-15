// Saving records one by one: file names for the portal PDFs, and "Save as PDF" for a record that came without one.

const clean = (s) =>
  String(s ?? "")
    .trim()
    .replace(/[^\w.-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");

/** "Patta", plot -> "Patta, survey 374/2, Kovur" (the PDF title and, cleaned, the file name) */
export function docLabel(what, p) {
  const sv = p?.survey_no ? `survey ${p.survey_no}${p.subdiv ? "/" + p.subdiv : ""}` : "";
  return [what, sv, p?.village].filter(Boolean).join(", ");
}

/** "Patta, survey 374/2, Kovur" -> "Patta_survey-374-2_Kovur.pdf" */
export function fileName(label) {
  const base = String(label ?? "")
    .split(",")
    .map(clean)
    .filter(Boolean)
    .join("_");
  return (base || "document") + ".pdf";
}

const esc = (x) =>
  String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const PRINT_CSS = `@page{size:A4;margin:14mm}
body{font:13px/1.5 "IBM Plex Sans Variable",system-ui,sans-serif;color:#111;margin:0}
h1{font-size:20px;margin:0 0 4px}.sub{color:#555;font-size:12px;margin:0 0 16px}
table{border-collapse:collapse;width:100%;margin:0 0 14px}th,td{border:1px solid #bbb;padding:5px 7px;text-align:left;vertical-align:top}
th{background:#f2f2f2;width:32%}`;

/**
 * Print `html` (already-escaped markup, e.g. a rendered record's innerHTML) on its own page, so the person can
 * save it as a PDF. Uses a hidden iframe, removed once the print dialog closes.
 */
export function printHtml(title, html) {
  const fr = document.createElement("iframe");
  fr.setAttribute("aria-hidden", "true");
  fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(fr);
  const d = fr.contentDocument;
  d.open();
  d.write(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}</style></head>` +
      `<body><h1>${esc(title)}</h1><p class="sub">Saved from PlotChoice on ${esc(new Date().toLocaleString("en-IN"))}</p>${html}</body></html>`,
  );
  d.close();
  const w = fr.contentWindow;
  const old = document.title;
  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    document.title = old;
    setTimeout(() => fr.remove(), 0);
  };
  w.addEventListener("afterprint", cleanup);
  document.title = title; // Chrome suggests this as the PDF file name
  w.focus();
  w.print();
}

const row = (cells, tag = "td") => `<tr>${cells.map((c) => `<${tag}>${esc(c)}</${tag}>`).join("")}</tr>`;

/** A record's fields {name: value} and rows (arrays, or objects with the column names as keys) as table markup */
export function recordHtml(fields = {}, rows = []) {
  const kv = Object.entries(fields).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`);
  let grid = [];
  if (rows.length && Array.isArray(rows[0])) grid = rows.filter((r) => r.length > 2).map((r) => row(r));
  else if (rows.length) {
    const cols = Object.keys(rows[0]);
    grid = [row(cols, "th"), ...rows.map((r) => row(cols.map((c) => r[c])))];
  }
  return [kv, grid]
    .filter((t) => t.length)
    .map((t) => `<table><tbody>${t.join("")}</tbody></table>`)
    .join("");
}

export const FILE_GONE = "This file is no longer on the server. Fetch the record again.";

const EXT = { "application/pdf": ".pdf", "image/png": ".png", "image/jpeg": ".jpg" };

/**
 * Download the file at `url` under a name built from `label`, with the extension of the type the server sent.
 * Throws a message for the person when it cannot be downloaded.
 */
export async function saveFile(url, label) {
  const res = await fetch(url);
  if (!res.ok)
    throw new Error(
      [400, 404, 410].includes(res.status)
        ? FILE_GONE
        : `The file could not be downloaded (HTTP ${res.status}). Try again in a minute.`,
    );
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName(label).replace(/\.pdf$/, EXT[blob.type.split(";")[0]] || ".pdf");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
