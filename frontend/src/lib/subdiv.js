// The map often has no sub-division, or an older one; once the person picks or types one, or a step finds it,
// every record fetch reuses it.
import { useStore } from "../store/useStore.js";

const alnum = (s) => String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "");

/** "1/A2" and "1a2" are the same sub-division */
export const sameSub = (a, b) => alnum(a) === alnum(b);

/** sub-division to use for this plot: the one remembered from an earlier step, else the map's */
export const subFor = (p) => (p && useStore.getState().getFacts(p).subdiv_used) || p?.subdiv || "";

export const rememberSub = (p, v) => {
  v = String(v || "").trim();
  if (p && v && v !== "-") useStore.getState().setFact(p, "subdiv_used", v);
};

/** go back to the map's sub-division */
export const forgetSub = (p) => p && useStore.getState().setFact(p, "subdiv_used", undefined);
