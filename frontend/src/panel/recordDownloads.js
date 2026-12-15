// The records already fetched for a plot that can be saved from the plot panel, in the order shown.
import { recordHtml } from "../lib/download.js";

const has = (o) => o && Object.keys(o).length > 0;

/** [{id, what, url}] for a file kept on the server, or [{id, what, html}] for a record read without one */
export function downloadable(f) {
  const out = [];
  const pt = f.patta;
  if (pt) {
    const url = pt.pdf_url || pt.view_url;
    if (url) out.push({ id: "patta", what: "Patta / Chitta", url });
    else if (has(pt.fields) || (pt.rows || []).length)
      out.push({ id: "patta", what: "Patta / Chitta", html: recordHtml(pt.fields, pt.rows) });
  }
  if (f.fmb?.pdf_url) out.push({ id: "fmb", what: "FMB sketch", url: f.fmb.pdf_url });
  if (f.areg?.pdf_url) out.push({ id: "areg", what: "A-Register", url: f.areg.pdf_url });
  if (f.ec?.download_url) out.push({ id: "ec", what: "EC", url: f.ec.download_url });
  return out;
}
