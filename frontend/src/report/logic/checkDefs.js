// The built-in checks, in report order. Each definition:
//   id, label, record (a RECORDS key in checks.js: where the "checked on" time comes from),
//   key (the verdict cannot be "no blocking issue" without it), deny (summary wording that would call this check
//   clear; the drafted summary is rejected for it while the check is adverse),
//   resolve(p, f) -> { status, severity, finding, factFinding?, badge, source?, action?, floor?, data? }
//   (factFinding: the finding without personal names, sent to the summary service instead of `finding`).
import { CLEAR, ADVERSE, CONFIRM, NOT_CHECKED, CRITICAL, MODERATE, MINOR } from "./checkStatus.js";
import { years } from "./years.js";
import { dmy } from "./dates.js";
import { distanceText } from "./distanceText.js";
import { nOf } from "./plural.js";
import { ownership } from "./ownership.js";
import { gvFacts } from "./gvFacts.js";
import { restrictedLabels } from "./restrictedLabels.js";
import { pattaSurveyMismatch } from "./surveyMismatch.js";
import { landClasses } from "./landClass.js";
import { sroOffice, tahsildarOffice, vaoOffice } from "./offices.js";
import { ecourts } from "./ecourtsCheck.js";
import { LOCATION_CHECKS } from "./locationChecks.js";

const notChecked = (finding, action = "", badge = "Not checked") => ({ status: NOT_CHECKED, finding, action, badge });

const ecSource = (f) =>
  f.ec
    ? `Encumbrance certificate${f.ec.source === "upload" ? " (uploaded)" : ""}${f.ec.sro ? `, ${f.ec.sro} SRO` : ""}`
    : "Encumbrance certificate (tnreginet.gov.in)";

const ecAction = (p, f) => `Apply for an EC covering at least 30 years at ${sroOffice(p, f)} or on tnreginet.gov.in.`;

const encumbrance = {
  id: "encumbrance",
  label: "Loans and charges (EC)",
  record: "ec",
  key: true,
  source: (p, f) => ecSource(f),
  deny: /\b(no|without any|free (of|from)( any)?) (open |outstanding |active |existing |pending )?(loans?|mortgages?|encumbrances?|charges?)\b|வில்லங்கம் இல்லை/i,
  resolve(p, f) {
    const ec = f.ec,
      L = f.loans;
    const data = {
      fetched: !!ec,
      loansRead: !!(ec && L),
      open: L?.open_loans || 0,
      unmatched: L?.unmatched_closers?.length || 0,
      nil: !!ec?.nil,
    };
    if (!ec) return { ...notChecked("Encumbrance certificate not fetched", ecAction(p, f)), data };
    if (!L)
      return {
        ...notChecked("EC fetched, but its loans and releases were not read", "Read the EC for loans and releases, or have an advocate review it.", "Loans not read"),
        data,
      };
    if (data.open)
      return {
        status: ADVERSE,
        severity: MODERATE,
        floor: "MEDIUM",
        finding: `${nOf(data.open, "loan")} in the EC ${data.open > 1 ? "have" : "has"} no recorded release`,
        badge: "Open loan",
        action: `Ask the seller for the lender's closure letter and the registered release deed for each open loan, and confirm them at ${sroOffice(p, f)}.`,
        data,
      };
    if (data.nil)
      return {
        status: CONFIRM,
        severity: MINOR,
        finding: `Nil EC: no registered documents from ${dmy(ec.from)} to ${dmy(ec.to)}`,
        badge: "Nil EC",
        action: `Confirm with ${sroOffice(p, f)} that the village and survey searched match the title deed.`,
        data,
      };
    if (data.unmatched)
      return {
        status: CONFIRM,
        severity: MINOR,
        finding: `${nOf(data.unmatched, "release")} in the EC ${data.unmatched > 1 ? "name" : "names"} no loan in this period`,
        badge: "Confirm",
        action: "Ask the seller for the earlier loan documents these releases close.",
        data,
      };
    return { status: CLEAR, finding: "No open loan in the EC", badge: "Clear", data };
  },
};

const ecCoverage = {
  id: "ec_coverage",
  label: "EC period (30 years)",
  record: "ec",
  key: true,
  source: (p, f) => ecSource(f),
  resolve(p, f) {
    const ec = f.ec;
    if (!ec) return { ...notChecked("EC period not known: no EC fetched", ecAction(p, f)), data: { years: 0 } };
    const yrs = years(ec.from, ec.to);
    if (yrs >= 30) return { status: CLEAR, finding: `EC covers ${yrs} years`, badge: `${yrs} years`, data: { years: yrs } };
    return {
      status: CONFIRM,
      severity: MODERATE,
      finding: `EC covers only ${yrs} years (30 recommended)`,
      badge: `${yrs} years`,
      action: `Apply for an EC for the full 30 years at ${sroOffice(p, f)}.`,
      data: { years: yrs },
    };
  },
};

const ownerMatch = {
  id: "owner_match",
  label: "Seller is the current owner",
  record: "patta",
  key: true,
  source: "Patta and encumbrance certificate",
  deny: /\b(owners?|names?) (match|matches|agree|agrees|tally|tallies)\b|\bmatches the (latest )?(buyer|ec)\b/i,
  resolve(p, f) {
    const o = ownership(f);
    const data = { match: o.match };
    if (o.match === true)
      return { status: CLEAR, finding: "Patta owner is the buyer in the latest EC transfer", badge: "Agrees", data };
    if (o.match === false)
      return {
        status: ADVERSE,
        severity: MODERATE,
        floor: "MEDIUM",
        finding: "Patta owner differs from the buyer in the latest EC transfer",
        badge: "Mismatch",
        action: `Ask the seller for the patta transfer order, and confirm the current patta holder with ${vaoOffice(p)} and ${tahsildarOffice(p)}.`,
        data,
      };
    if (!f.patta && !f.ec)
      return { ...notChecked("Owner not compared: neither the patta nor the EC was read", "Get the patta and the EC, and confirm the seller holds the patta."), data };
    return {
      status: CONFIRM,
      severity: MODERATE,
      finding: !f.patta
        ? "Owner not compared: the patta was not read"
        : !f.ec
          ? "Owner not compared: the EC was not fetched"
          : !o.pattaOwner
            ? "Owner not compared: the owner's name was not read from the patta"
            : o.transfers.length
              ? "Owner not compared: names in the EC transfers were not read"
              : "Owner not compared: no sale, gift or settlement in this EC",
      badge: "Partial",
      action: "Compare the patta owner with the buyer named in the latest registered sale deed.",
      data,
    };
  },
};

const PATTA_SOURCE = {
  upload: "Patta (uploaded)",
  tslr: "TSLR extract (eservices.tn.gov.in)",
  tngis: "Patta via TNGIS GI Viewer",
};

const patta = {
  id: "patta",
  label: "Patta / chitta",
  record: "patta",
  key: true,
  source: (p, f) => PATTA_SOURCE[f.patta?.source] || "Patta (eservices.tn.gov.in)",
  resolve(p, f) {
    if (!f.patta)
      return notChecked("Patta not read", `Read the patta on eservices.tn.gov.in, or get a copy from the seller and confirm it with ${vaoOffice(p)}.`);
    if (pattaSurveyMismatch(f.patta, p))
      return {
        status: CONFIRM,
        severity: MODERATE,
        finding: `The patta lists survey ${f.patta.surveys.join(", ")}, not survey ${p.survey_no}`,
        badge: "Other survey",
        action: `Get the patta for survey ${p.survey_no} from eservices.tn.gov.in or ${vaoOffice(p)}.`,
      };
    return { status: CLEAR, finding: "Patta read for this survey", badge: "Read" };
  },
};

const classification = {
  id: "classification",
  label: "Land classification (A-Register)",
  record: "areg",
  source: (p, f) => (f.areg?.source === "tslr" ? "TSLR extract (eservices.tn.gov.in)" : f.areg ? "A-Register (eservices.tn.gov.in)" : "A-Register"),
  deny: /\b(private|ryotwari) land\b|\bnot (a )?(government|poramboke|temple) land\b/i,
  resolve(p, f) {
    const A = f.areg?.land;
    const classes = landClasses(f);
    const isPrivate = A?.verdict === "private";
    const data = {
      classes,
      isPrivate,
      aregRead: !!f.areg,
      aregSource: f.areg?.source === "tslr" ? "TSLR extract" : "A-Register",
      scoreNote: "",
    };
    const hits = classes.filter((c) => c.hit);
    const severe = hits.filter((c) => !c.confirmOnly);
    if (A?.verdict === "restricted" || severe.length) {
      const fromAreg = A?.verdict === "restricted";
      const what = fromAreg ? restrictedLabels(A).join(", ") || severe.map((c) => c.label).join(", ") : severe.map((c) => c.label).join(", ");
      data.scoreNote = fromAreg
        ? "A-Register: " + restrictedLabels(A).join(", ").toLowerCase()
        : "patta land type: " + what.toLowerCase();
      return {
        status: ADVERSE,
        severity: CRITICAL,
        floor: "HIGH",
        finding: fromAreg ? `A-Register classifies the land as ${what}` : `Patta land type reads “${f.patta.fields["Land type"]}” (${what})`,
        badge: "Restricted",
        action: `Do not pay. Get the A-Register extract certified by ${tahsildarOffice(p)} and ask whether this land can be registered.`,
        data,
      };
    }
    if (hits.length)
      return {
        status: CONFIRM,
        severity: MODERATE,
        finding: `${hits.map((c) => c.label).join(", ")} land: confirm how it came into private ownership`,
        badge: "Confirm",
        action: `Ask ${tahsildarOffice(p)} for the patta's origin (natham or ryotwari patta) before paying.`,
        data,
      };
    if (isPrivate) return { status: CLEAR, finding: "A-Register shows private (ryotwari) land", badge: "Private", data };
    if (f.areg)
      return {
        status: CONFIRM,
        severity: MODERATE,
        finding: "The A-Register extract does not show the land type clearly",
        badge: "Confirm",
        action: `Ask ${vaoOffice(p)} for the A-Register entry and confirm the land classification.`,
        data,
      };
    return { ...notChecked("Land classification not read", "Fetch the A-Register on eservices.tn.gov.in, or ask the VAO for the extract."), data };
  },
};

const waqf = {
  id: "waqf",
  label: "Waqf Board lands list",
  record: "waqf",
  source: "Waqf Board lands list (tnwb.tn.gov.in)",
  deny: /\bnot (listed as |a )?waqf\b|\bno waqf\b/i,
  resolve(p, f) {
    const st = f.waqf?.status;
    if (st === "waqf")
      return {
        status: ADVERSE,
        severity: CRITICAL,
        floor: "HIGH",
        finding: "Listed in the Tamil Nadu Waqf Board lands list",
        badge: "Waqf land",
        action: "Do not pay. Ask the Tamil Nadu Waqf Board in writing for a clearance on this survey.",
      };
    if (st === "check")
      return {
        status: CONFIRM,
        severity: MODERATE,
        finding: "Possible Waqf entry: same survey number, different sub-division or village not compared",
        badge: "Check",
        action: "Check the entry on tnwb.tn.gov.in and ask the Waqf Board in writing.",
      };
    if (st === "clear") return { status: CLEAR, finding: "Survey not in the Waqf Board lands list", badge: "Not listed" };
    return notChecked("Waqf Board lands list not searched", "Search the Tamil Nadu Waqf Board lands list for this survey.");
  },
};

const hrce = {
  id: "hrce",
  label: "HR&CE temple land register",
  record: "hrce",
  source: (p, f) =>
    f.hrce?.source || (p?.state === "AP" ? "IGRS AP Section 22-A register (registration.ap.gov.in)" : "HR&CE temple lands register (hrce.tn.gov.in)"),
  deny: /\bnot (listed as |a )?(hr&?ce|temple) land\b|\bnot in the (hr&?ce|temple)\b/i,
  resolve(p, f) {
    const st = f.hrce?.status;
    const ap = p?.state === "AP" || f.hrce?.state === "AP";
    if (st === "hrce")
      return {
        status: ADVERSE,
        severity: CRITICAL,
        floor: "HIGH",
        finding: ap ? "Listed as temple land on IGRS AP Section 22-A" : "Listed in the Tamil Nadu HR&CE temple lands register",
        badge: "Temple land",
        action: ap
          ? "Do not pay. Section 22-A prohibits registration of temple land; confirm with the Sub-Registrar office."
          : "Do not pay. Ask the HR&CE Department in writing for a clearance on this survey.",
      };
    if (st === "check")
      return {
        status: CONFIRM,
        severity: MODERATE,
        finding: ap
          ? "Not temple-listed, but listed under IGRS AP Section 22-A Prohibited Properties (or another sub-division)"
          : "Possible HR&CE temple land entry: same survey number, different sub-division or village not compared",
        badge: "Check",
        action: ap
          ? "Confirm the Section 22-A prohibited entry on registration.ap.gov.in and at the Sub-Registrar office."
          : "Check the entry on hrce.tn.gov.in and confirm with the HR&CE Department.",
      };
    if (st === "clear")
      return {
        status: CLEAR,
        finding: ap ? "Survey not in the IGRS AP temple / Section 22-A list" : "Survey not in the HR&CE temple lands register",
        badge: "Not listed",
      };
    return notChecked(
      ap ? "Temple / Section 22-A list not searched" : "HR&CE temple land register not searched",
      ap
        ? "Run the Temple land check for this survey on registration.ap.gov.in."
        : "Search the HR&CE temple lands register on hrce.tn.gov.in for this survey.",
    );
  },
};

const boundary = {
  id: "boundary",
  label: "Boundary on the cadastral map",
  record: "map",
  source: "TNGIS cadastral map (2023–24 snapshot)",
  resolve(p) {
    return p.geometry
      ? { status: CLEAR, finding: "Boundary found on the TNGIS cadastral map", badge: "TNGIS" }
      : notChecked(
          "Plot not on the map: boundary, area and road widening not checked",
          "Check the boundary on the TNGIS GI Viewer and against the FMB sketch.",
          "Not on map",
        );
  },
};

const fmb = {
  id: "fmb",
  label: "FMB sketch",
  record: "fmb",
  source: "FMB sketch, Survey and Settlement Department",
  resolve(p, f) {
    return f.fmb
      ? { status: CLEAR, finding: "FMB sketch obtained", badge: "Fetched" }
      : notChecked("FMB sketch not fetched", "Get the FMB sketch from eservices.tn.gov.in and compare its measurements on site.");
  },
};

/** Notices are loaded only when the backend says so; an unknown count is treated as not loaded. */
export const noticesLoaded = (rw) =>
  rw?.status === "notified" || (rw?.sources_checked || []).some((s) => /notices loaded: [1-9]/i.test(s));

const road = {
  id: "road",
  label: "Road widening",
  record: "map",
  source: (p) =>
    noticesLoaded(p.road_widening)
      ? "NH centre lines and gazette acquisition notices"
      : "NH centre lines. Acquisition notices not loaded; corridor model only",
  deny: /\bno (road )?(acquisition|widening)\b|\bnot (affected by|notified for) (road )?(widening|acquisition)\b/i,
  resolve(p) {
    const rw = p.road_widening;
    if (!rw)
      return notChecked(
        p.geometry ? "Road widening not checked" : "Road widening not checked: plot not on the map",
        "Check the plot on the TNGIS GI Viewer for highway alignments.",
      );
    const pct = Math.max(...(rw.corridor || []).map((h) => h.pct_60 || 0), 0);
    if (rw.status === "notified")
      return {
        status: ADVERSE,
        severity: CRITICAL,
        floor: "HIGH",
        finding: "Survey named in a road acquisition notice",
        badge: "Notified",
        action: "Do not pay. Get the notification from the NHAI project office or the Highways Department (Land Acquisition) and check the area to be taken.",
        data: { pct },
      };
    if (rw.status === "corridor")
      return {
        status: CONFIRM,
        severity: MODERATE,
        finding: `Inside the modelled ${rw.corridor.map((h) => h.road).join(", ")} widening corridor (${pct}% of the plot)`,
        badge: "Corridor",
        action: `Ask the NHAI project office or the Highways Department whether 3A, 3D or Section 15 notices cover ${p.village || "this village"}.`,
        data: { pct },
      };
    return { status: CLEAR, finding: "No national-highway widening corridor on this survey", badge: noticesLoaded(rw) ? "Clear" : "Corridor model only", data: { pct } };
  },
};

const htLine = {
  id: "ht_line",
  label: "HT power lines",
  record: "map",
  source: (p) => p.power?.source || "Power line map",
  deny: /\bno (ht |high[- ]tension |power |electric(ity)? )lines?\b/i,
  resolve(p) {
    const P = p.power,
      st = P?.status;
    const data = { crosses: st === "crosses", corridor: st === "corridor" };
    const action = "Ask TANGEDCO / TANTRANSCO for the line voltage and the clearance required before planning any building.";
    if (st === "crosses") {
      const x = P.crosses[0];
      return {
        status: ADVERSE,
        severity: MODERATE,
        floor: "MEDIUM",
        finding: `HT power line${x?.kv ? ` (${x.kv} kV)` : ""} crosses the plot${P.towers_on_plot ? ", with a tower on it" : ""}`,
        badge: "Over plot",
        action,
        data,
      };
    }
    if (st === "corridor") {
      const x = P.corridor[0];
      return {
        status: ADVERSE,
        severity: MODERATE,
        finding: `Inside the safety corridor of a ${x?.kv ? x.kv + " kV " : ""}HT line${x?.distance_m != null ? ` (${distanceText(x.distance_m)} away)` : ""}`,
        badge: "Corridor",
        action,
        data,
      };
    }
    if (st === "near")
      return { status: CONFIRM, severity: MINOR, finding: "HT power line near the plot", badge: "Nearby", action: "Measure the distance to the line on site.", data };
    if (st === "clear") return { status: CLEAR, finding: "No HT power line mapped over or near the plot", badge: "None mapped", data };
    return { ...notChecked("HT power lines not checked"), data };
  },
};

/** Water body and burial ground map overlaps share one rule; the A-Register (a government record) outranks the map. */
const overlapCheck = ({ id, label, layer, what, deny, source, action }) => ({
  id,
  label,
  record: "map",
  deny,
  source: (p) => p[layer]?.source || source,
  resolve(p, f) {
    const X = p[layer],
      st = X?.status;
    const isPrivate = f.areg?.land?.verdict === "private";
    const big = st === "inside" && X.inside.some((x) => x.pct >= 10);
    const data = { inside: st === "inside", big, near: st === "near", nearM: X?.near_m, isPrivate };
    const act = action(p);
    if (st === "inside") {
      const x = X.inside[0];
      const overlap = `Plot overlaps a mapped ${x.kind || what} (${x.pct}% of the plot)`;
      if (big && !isPrivate)
        return { status: ADVERSE, severity: MODERATE, floor: "MEDIUM", finding: overlap, badge: "Overlap", action: act, data };
      return {
        status: CONFIRM,
        severity: MODERATE,
        finding: isPrivate ? `${overlap}; the A-Register shows private land` : overlap,
        badge: "Overlap",
        action: act,
        data,
      };
    }
    if (st === "near") {
      const n = X.near[0];
      return {
        status: CONFIRM,
        severity: MINOR,
        finding: `A ${n?.kind || what} is ${distanceText(n?.distance_m ?? X.near_m)} from the plot`,
        badge: "Nearby",
        action: act,
        data,
      };
    }
    if (st === "clear") return { status: CLEAR, finding: `No mapped ${what} on or next to the plot`, badge: "None mapped", data };
    return { ...notChecked(`${label} not checked`), data };
  },
});

const water = overlapCheck({
  id: "water",
  label: "Water bodies",
  layer: "water",
  what: "water body",
  source: "Water bodies map",
  deny: /\bno water ?bod(y|ies)\b/i,
  action: (p) => `Compare the FMB sketch with the water's edge on site, and confirm the classification with ${tahsildarOffice(p)}.`,
});

const burial = overlapCheck({
  id: "burial",
  label: "Burial grounds",
  layer: "burial",
  what: "burial ground",
  source: "Burial grounds map",
  deny: /\bno (burial|cemetery|crematori)/i,
  action: (p) => `Confirm with ${tahsildarOffice(p)} and the local body whether any part is a burial ground.`,
});

const guideline = {
  id: "guideline",
  label: "Guideline value",
  record: "guideline",
  source: (p, f) => (gvFacts(f)?.from === "tngis" ? "TNGIS GI Viewer (G-Value)" : "Guideline value, tnreginet.gov.in"),
  resolve(p, f) {
    const g = gvFacts(f);
    return g
      ? { status: CLEAR, finding: `Guideline value read: ${String(g.text).replace(/\s+/g, " ").slice(0, 80)}`, badge: "Read" }
      : notChecked("Guideline value not read", "Look up the guideline value on tnreginet.gov.in before agreeing the stamp duty.");
  },
};

const groundwater = {
  id: "groundwater",
  label: "Groundwater",
  record: "map",
  source: (p) => p.groundwater?.source || "CGWB observation wells",
  resolve(p) {
    const G = p.groundwater;
    if (G?.status !== "ok") return notChecked("Groundwater not checked");
    const deep = G.band === "deep" || G.band === "very deep";
    return deep
      ? {
          status: CONFIRM,
          severity: MINOR,
          finding: `Groundwater is ${G.band}: about ${G.avg_depth_m} m below ground at the nearest wells`,
          badge: G.band,
          action: "Ask neighbours about borewell depth and yield, and plan for a deep borewell or a water connection.",
        }
      : { status: CLEAR, finding: `Groundwater about ${G.avg_depth_m} m below ground (${G.band})`, badge: G.band || "Read" };
  },
};

const soil = {
  id: "soil",
  label: "Soil type",
  record: "map",
  source: (p) => p.soil?.source || "ISRIC SoilGrids",
  resolve(p) {
    const S = p.soil;
    if (S?.status !== "ok") return notChecked("Soil type not checked");
    const name = `${S.common} (${S.group})`;
    if (S.risk === "low") return { status: CLEAR, finding: `${name}, ${S.texture.toLowerCase()} subsoil`, badge: S.common };
    return {
      status: CONFIRM,
      severity: S.risk === "high" ? MODERATE : MINOR,
      finding: `${name}: ${S.note}`,
      badge: S.risk === "high" ? "Soil test" : "Check",
      action: "Get a soil test (bearing capacity, and swelling for clay soils) before designing the foundation, and budget for it.",
    };
  },
};

const nearby = {
  id: "nearby",
  label: "Location and connectivity",
  record: "map",
  source: (p) => p.nearby?.source || "OpenStreetMap",
  resolve(p) {
    return p.nearby?.status === "ok"
      ? { status: CLEAR, finding: "Schools, hospitals and transport mapped", badge: "Mapped" }
      : notChecked("Nearby places not checked");
  },
};

const nuisance = {
  id: "nuisance",
  label: "Nuisance and pollution",
  record: "map",
  source: (p) => p.nearby?.source || "OpenStreetMap",
  resolve(p) {
    if (p.nearby?.status !== "ok") return notChecked("Landfills and industrial areas not checked");
    const w = p.nearby.warnings || [];
    if (!w.length) return { status: CLEAR, finding: "No landfill or industrial area mapped close by", badge: "None close" };
    return {
      status: CONFIRM,
      severity: MINOR,
      finding: w.map((x) => `${x.label} ${x.inside ? "touches the plot" : "about " + distanceText(x.m) + " away"}`).join("; "),
      badge: "Nearby",
      action: "Visit at different times of day to judge smell, noise and traffic.",
    };
  },
};

const tasmac = {
  id: "tasmac",
  label: "TASMAC shops",
  record: "map",
  source: "TASMAC shop list",
  resolve(p) {
    const T = p.tasmac;
    if (T?.status === "none_near")
      return { status: CLEAR, finding: `No operating TASMAC shop mapped within ${distanceText(T.look_m)}`, badge: "None mapped near" };
    if (T?.status !== "ok" || !T.nearest) return notChecked("TASMAC shops not checked");
    const n = T.nearest;
    const where = n.on_plot ? "A TASMAC shop is mapped on the plot" : `Nearest TASMAC shop about ${distanceText(n.distance_m)} away`;
    const badge = n.on_plot ? "On the plot" : distanceText(n.distance_m);
    return n.distance_m <= 500
      ? { status: CONFIRM, severity: MINOR, finding: where, badge, action: "Visit the area in the evening." }
      : { status: CLEAR, finding: where, badge };
  },
};

const facilities = {
  id: "facilities",
  label: "Government facilities",
  record: "tngis",
  source: "TNGIS GI Viewer (N-Facility)",
  resolve(p, f) {
    return f.tngis?.facilities
      ? { status: CLEAR, finding: "Nearby government facilities listed by TNGIS", badge: "Official" }
      : notChecked("Government facilities not checked");
  },
};

export const BUILTIN_CHECKS = [
  encumbrance,
  ecCoverage,
  patta,
  ownerMatch,
  classification,
  waqf,
  hrce,
  ecourts,
  boundary,
  fmb,
  road,
  water,
  burial,
  htLine,
  ...LOCATION_CHECKS,
  guideline,
  nuisance,
  tasmac,
  groundwater,
  soil,
  nearby,
  facilities,
];
