// Pure pieces of the TNGIS GI Viewer step.
import { enc } from "../lib/api.js";

/** link to a file the GI Viewer lookup saved on our server ("" when there is none) */
export const fileUrl = (f) => (f && f.file ? `/api/docs/tngis/file/${enc(f.file)}` : "");

/**
 * What a successful /api/docs/tngis/lookup puts into the plot's facts:
 * {patta, fmb?, tngis}. `fmb` is only present when the lookup returned the FMB sketch.
 */
export function tngisFacts(r, when = new Date().toISOString()) {
  const info = r.info || {};
  const rows = r.owners || [];
  const head = (rows[0] || []).map((c) => String(c).toLowerCase());
  const oc = head.findIndex((c) => /owner|உரிமையாளர்/.test(c));
  const names = rows
    .slice(oc >= 0 ? 1 : 0)
    .map((rw) => rw[oc >= 0 ? oc : 1])
    .filter(Boolean);
  const fields = {};
  if (names.length) fields["Owner(s)"] = names.join("; ");
  (r.land_details_rows || []).forEach((rw) => {
    if (rw.length === 2 && rw[0] && rw[1]) fields[rw[0]] = rw[1];
  });
  if (info.ulpin) fields["ULPIN"] = info.ulpin;
  const out = {
    patta: {
      source: "tngis",
      when,
      fields,
      rows,
      surveys: info.survey
        ? [info.survey + (info.subdiv && info.subdiv !== "-" ? "/" + info.subdiv : "")]
        : [],
      view_url: fileUrl(r.patta_view),
    },
  };
  if (r.fmb) out.fmb = { when, pdf_url: fileUrl(r.fmb), source: "tngis" };
  out.tngis = {
    when,
    info,
    guideline: r.guideline_text || "",
    land: r.land || {},
    land_details: r.land_details_rows || [],
    facilities: r.facilities || null,
  };
  return out;
}

/**
 * The "have we been logged in to the GI Viewer?" check made once after the app loads.
 * Returns what happened: "off" (not configured / fetcher not running), "in", or "asked" / "out" (not logged in;
 * "asked" = we opened the login dialog, which happens once per browser session).
 */
export async function tngisOnLoad({ api, setTngis, openLogin, storage }) {
  try {
    const st = await api("/api/docs/tngis/status");
    if (!st.configured) return "off"; // no GI Viewer login in .env: stay quiet
    setTngis({ configured: true, loggedIn: !!st.logged_in });
    if (st.logged_in) return "in";
    let asked = false;
    try {
      asked = storage.getItem("pc_tngis_asked") === "1";
    } catch {
      /* off */
    }
    if (asked) return "out";
    try {
      storage.setItem("pc_tngis_asked", "1");
    } catch {
      /* off */
    }
    if (openLogin() === false) {
      // another dialog is open (the person got there first): do not replace it; ask again on the next load
      try {
        storage.removeItem("pc_tngis_asked");
      } catch {
        /* off */
      }
      return "busy";
    }
    return "asked";
  } catch {
    return "off"; // fetcher not running: nothing to show
  }
}
