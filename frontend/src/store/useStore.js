// The shared app state (zustand). Components subscribe with narrow selectors; async flows call
// useStore.getState().action(...) from outside React.
import { create } from "zustand";
import { plotKey } from "../lib/format.js";

export const HINT = {
  zoomIn: "Zoom in to see survey plots.",
  zoomForNumbers: "Zoom in for survey numbers, or click a plot for details.",
  click: "Click a plot on the map for details.",
};

// Fetched records are kept in this browser for 30 days per survey, so the same plot does not cost another OTP
// or captcha. They never leave this computer.
const CACHE_KEY = "pc_saved_records_v1";
const CACHE_DAYS = 30;
export const CACHE_MAX = 300;
const DAY = 864e5;
/** the fact keys kept between visits (everything else is for this session only) */
const KEEP = ["ec", "loans", "patta", "areg", "tslr", "waqf", "hrce", "fmb", "ecourts", "subdiv_used"];

const fresh = (entry, now) => now - entry.saved <= CACHE_DAYS * DAY;

const readCache = () => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
  } catch {
    return {};
  }
};

/**
 * Save the newest entries first. When storage is full, drop the oldest half and try again, so a full store never
 * stops new records from being saved.
 */
function writeCache(c) {
  let keys = Object.keys(c).sort((a, b) => c[b].saved - c[a].saved);
  while (keys.length) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(keys.map((k) => [k, c[k]]))));
      return;
    } catch {
      if (keys.length === 1) break;
      keys = keys.slice(0, Math.ceil(keys.length / 2));
    }
  }
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* storage is off */
  }
}

function loadSaved(p) {
  const hit = readCache()[plotKey(p)];
  if (!hit || !fresh(hit, Date.now())) return null;
  return { ...hit.facts, _saved: hit.saved };
}

function persist(p, facts) {
  if (!p || p.id == null || !p.survey_no || !facts) return;
  const kept = Object.fromEntries(KEEP.filter((k) => facts[k] !== undefined).map((k) => [k, facts[k]]));
  if (!Object.keys(kept).length) return;
  const now = Date.now();
  const c = readCache();
  c[plotKey(p)] = { saved: now, facts: kept };
  const keys = Object.keys(c)
    .filter((k) => fresh(c[k], now))
    .sort((a, b) => c[b].saved - c[a].saved)
    .slice(0, CACHE_MAX);
  writeCache(Object.fromEntries(keys.map((k) => [k, c[k]])));
}

const NO_FACTS = Object.freeze({});

export const useStore = create((set, get) => ({
  /** ParcelInfo from /api/parcel or /api/find, or null */
  parcel: null,
  /** where the plot was clicked, or its centroid: {lng, lat} */
  pin: null,
  selectParcel: (parcel, lng, lat) => {
    set((s) => {
      if (s.facts[parcel.id]) return { parcel, pin: { lng, lat } };
      const saved = loadSaved(parcel);
      return { parcel, pin: { lng, lat }, ...(saved && { facts: { ...s.facts, [parcel.id]: saved } }) };
    });
  },
  clearParcel: () => set({ parcel: null, pin: null }),

  /** Facts (EC, loans, Patta, FMB, TNGIS, guideline value, ...) keyed by parcel.id. Replaced, never mutated. */
  facts: {},
  /** facts of a plot ({} if none), for code outside React; components use useFacts() */
  getFacts: (p) => (p ? (get().facts[p.id] ?? NO_FACTS) : NO_FACTS),
  /** setFact(p, "loans", r) or setFact(p, {loans, ec}); the keepable facts are saved to this browser */
  setFact: (p, keyOrPatch, value) => {
    if (!p) return;
    const patch = typeof keyOrPatch === "string" ? { [keyOrPatch]: value } : keyOrPatch;
    const next = { ...(get().facts[p.id] || loadSaved(p)), ...patch };
    set((s) => ({ facts: { ...s.facts, [p.id]: next } }));
    persist(p, next);
  },
  /** drop the saved records of this plot so the next run fetches them fresh */
  forgetFacts: (p) => {
    const c = readCache();
    delete c[plotKey(p)];
    writeCache(c);
    set((s) => {
      const facts = { ...s.facts };
      delete facts[p.id];
      return { facts };
    });
  },

  /** the one open dialog: {kind, props, n}; kind is a key of KINDS in docs/DialogHost.jsx */
  dialog: null,
  openDialog: (kind, props = {}) => set({ dialog: { kind, props, n: (get().dialog?.n || 0) + 1 } }),
  /** byUser (close button, backdrop, Esc) also stops a running land-report run */
  closeDialog: ({ byUser = false } = {}) => set(byUser ? { dialog: null, chain: null } : { dialog: null }),

  /** land-report run: {steps: ["ec", "tngis", ...], i} or null; driven by docs/chain.js */
  chain: null,
  setChain: (chain) => set({ chain }),

  /** {parcel, facts} shown in the report preview, or null; opened by report/openReport.js */
  report: null,
  setReport: (report) => set({ report }),

  tngis: { configured: false, loggedIn: false },
  setTngis: (patch) => set((s) => ({ tngis: { ...s.tngis, ...patch } })),

  hint: HINT.click,
  status: "",
  setHint: (hint) => set({ hint }),
  setStatus: (status) => set({ status }),

  /** camera controls set by <MapView>: {flyTo, fitBounds, fitPoints, width}; null until the map exists */
  mapApi: null,
  setMapApi: (mapApi) => set({ mapApi }),

  /** /api/meta answer; null until loaded, false when the map server cannot be reached */
  meta: null,
  setMeta: (meta) => set({ meta }),
  basemap: "Satellite",
  setBasemap: (basemap) => set({ basemap }),
  layerOn: { village: true, survey: true, roads: true, tasmac: true, labels: true },
  setLayerOn: (key, on) => set((s) => ({ layerOn: { ...s.layerOn, [key]: on } })),
  /** "lat, lng" under the cursor (footer) */
  coords: "",
  setCoords: (coords) => set({ coords }),
}));

/** facts of a plot, re-rendering when they change */
export const useFacts = (p) => useStore((s) => (p ? (s.facts[p.id] ?? NO_FACTS) : NO_FACTS));
