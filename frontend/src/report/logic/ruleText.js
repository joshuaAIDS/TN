import { fmtIN as fmt } from "../../lib/format.js";
import { years } from "./years.js";
import { dmy } from "./dates.js";
import { distanceText } from "./distanceText.js";
import { nOf } from "./plural.js";
import { areaUnits, surveyLabel } from "./plot.js";
import { ownership } from "./ownership.js";
import { restrictedLabels } from "./restrictedLabels.js";
import { noticesLoaded } from "./checkDefs.js";
import { NOT_CHECKED } from "./checkStatus.js";

export const CORRIDOR_ONLY = "Acquisition notices are not loaded, so this is a corridor model only.";

/**
 * The standard wording of the summary, used until a drafted summary arrives (and whenever it is rejected):
 * { headline (the verdict), summary, to_confirm: [{ title, detail, source }], next_steps: [string], written_by }.
 */
export function ruleText(p, f, sc) {
  const ec = f.ec,
    L = f.loans,
    rw = p.road_widening;
  const { sqft, acres } = areaUnits(p);
  const ap = p.state === "AP";
  const subUnit = ap ? "mandal" : "taluk";
  const mapName = ap ? "APSAC" : "TNGIS";
  const s = [
    p.geometry
      ? `Survey ${surveyLabel(p)} in ${p.village} village, ${p.taluk} ${subUnit}, ${p.district} district, covers about ${fmt(sqft)} sq ft (${acres.toFixed(2)} acre) as drawn on the ${mapName} map.`
      : `Survey ${surveyLabel(p)} in ${p.village} village${p.district ? ", " + p.district + " district" : ""}, as stated in the uploaded document. The plot is not on the PlotChoice map, so its boundary, area and road widening were not checked.`,
  ];
  const toc = [],
    steps = [];
  if (ec) {
    const period = `${dmy(ec.from)} to ${dmy(ec.to)} (${years(ec.from, ec.to)} years)`;
    const docs = L?.entries?.length;
    s.push(
      ec.nil
        ? `The encumbrance certificate from ${ec.sro} SRO for ${period} shows no registered documents.`
        : `The encumbrance certificate from ${ec.sro} SRO for ${period} lists ${docs == null ? "several documents" : nOf(docs, "document")}.`,
    );
    if (L?.open_loans) {
      const n = L.open_loans;
      s.push(
        `${nOf(n, "loan document")} ${n > 1 ? "have" : "has"} no matching receipt or release in the EC, so ${n > 1 ? "they" : "it"} may still be open.`,
      );
      (L.loans || [])
        .filter((l) => l.status === "open")
        .forEach((l) =>
          toc.push({
            title: `Loan ${l.doc_no} has no release`,
            detail: `${l.nature}${l.amount ? " for ₹" + l.amount : ""}${l.date ? " registered " + l.date : ""}. No receipt or release naming it was found in this EC.`,
            source: "Encumbrance certificate",
          }),
        );
      steps.push("Ask the seller for the loan closure letter and the registered receipt or release for each open loan.");
    } else if (L?.loans?.length) s.push("Every loan in the EC has a matching receipt or release.");
    else if (!ec.nil) s.push("No loan (mortgage) documents were found in it.");
    if (ec.nil)
      toc.push({
        title: "Nil EC: confirm the village and SRO",
        detail: `A nil EC can also mean the land is registered under another village or SRO name than “${ec.reg_village}” at ${ec.sro}.`,
        source: "Encumbrance certificate",
      });
  } else {
    s.push("The encumbrance certificate has not been fetched, so loans and past sales are not checked.");
    steps.push("Fetch the EC for at least 30 years and check it for loans.");
  }
  if (rw?.status === "notified") {
    s.push("This survey is named in a road acquisition notice.");
    toc.push({
      title: "Road acquisition notice",
      detail: "The survey number appears in a gazette notice for road widening. Part or all of the land may be acquired.",
      source: "Gazette notices",
    });
  } else if (rw?.status === "corridor") {
    const h = rw.corridor[0];
    s.push(`Part of the plot lies inside the modelled widening corridor of ${h.road} (${h.pct_60}% within a 60 m right of way).`);
    toc.push({
      title: `${h.road} widening corridor`,
      detail: `${fmt(h.area_60_m2)} m² of the plot is within 30 m of the highway centre line. This is a model, not a notice.`,
      source: "NH centre lines (modelled corridor)",
    });
    steps.push("Ask NHAI or the Highways Department whether 3A, 3D or Section 15 notices cover this village.");
  } else if (rw) s.push(`No national-highway widening corridor touches this survey.${noticesLoaded(rw) ? "" : ` ${CORRIDOR_ONLY}`}`);
  if (!p.geometry)
    steps.push(
      ap
        ? "Check road widening and the boundary on Meebhoomi / APSAC, or add this district to PlotChoice."
        : "Check road widening and the boundary on the TNGIS GI Viewer, or add this district to PlotChoice.",
    );
  if (!f.patta) {
    s.push(ap ? "The 1-B (ROR) / Adangal has not been read." : "The patta (owner and land type) has not been read.");
    steps.push(
      ap
        ? "Check 1-B (ROR) and Adangal on Meebhoomi to confirm the seller is the pattadar for this survey."
        : "Read the patta and confirm the seller is the patta holder for this survey.",
    );
  }
  const o = ownership(f);
  if (o.match === false) {
    s.push("The patta owner is not the buyer in the latest transfer shown in the EC.");
    toc.push({
      title: "Patta and EC owners differ",
      detail:
        "The patta is in a different name from the latest buyer in the EC. The patta transfer (mutation) may be pending, or a sale may be unregistered.",
      source: "Patta and encumbrance certificate",
    });
    steps.push("Ask the seller for the patta transfer order, or apply for mutation before registration.");
  } else if (o.match === true) s.push("The patta owner matches the latest buyer in the EC.");
  const A = f.areg?.land;
  if (A?.verdict === "restricted") {
    const l = restrictedLabels(A).join(", ");
    s.push(`The A-Register classifies this survey as ${l.toLowerCase()}.`);
    toc.push({
      title: `A-Register: ${l}`,
      detail:
        "Temple, water-body and poramboke land usually cannot be sold privately. Confirm on the A-Register extract and with the Tahsildar before paying anything.",
      source: "A-Register (eservices.tn.gov.in)",
    });
    steps.push("Get the A-Register extract certified by the Village Administrative Officer or the Tahsildar.");
  } else if (A?.verdict === "private") s.push("The A-Register shows this survey as private (ryotwari) land.");
  else if (!f.areg)
    steps.push(
      ap
        ? "Check Adangal and the IGRS AP Section 22-A Prohibited Properties list before paying an advance."
        : "Check the A-Register to confirm the land is not temple, water-body or poramboke land.",
    );
  const W = p.water;
  if (W?.status === "inside") {
    const x = W.inside[0];
    s.push(`On the map the plot overlaps ${x.name ? x.name + " (" + x.kind + ")" : "a " + x.kind} by about ${fmt(x.overlap_m2)} m² (${x.pct}%).`);
    toc.push({
      title: "Plot overlaps a water body",
      detail: `${x.pct}% of the plot lies inside a mapped ${x.kind}. Water bodies cannot be bought or built on; boundaries on the map can be off by a few metres, so confirm with the FMB sketch and the A-Register.`,
      source: W.source,
    });
    steps.push("Compare the FMB sketch with the water body edge on the ground, and check the A-Register classification.");
  } else if (W?.status === "near")
    s.push(
      `A ${W.near[0].kind} is ${distanceText(W.near[0].distance_m)} from the plot; buffer rules around tanks and channels can limit building.`,
    );
  else if (W?.status === "clear") s.push("No mapped water body is on or next to the plot.");
  const P = p.power;
  if (P?.status === "crosses") {
    const x = P.crosses[0];
    s.push(`An HT power line${x.kv ? " (" + x.kv + " kV)" : ""} passes over the plot.`);
    toc.push({
      title: "HT power line over the plot",
      detail: `About ${x.length_m} m of ${x.kv ? x.kv + " kV " : ""}line crosses the plot${P.towers_on_plot ? " and a tower stands on it" : ""}. No construction is allowed under the line or inside its safety corridor.`,
      source: P.source,
    });
    steps.push("Ask TANGEDCO or TANTRANSCO for the line's voltage and safety corridor before planning any building.");
  } else if (P?.status === "corridor") {
    const x = P.corridor[0];
    s.push(`The plot is ${distanceText(x.distance_m)} from an HT power line, inside its usual safety corridor.`);
    toc.push({
      title: "Inside an HT line safety corridor",
      detail: `${x.kv ? `The ${x.kv} kV line` : "The line"} is ${distanceText(x.distance_m)} away; its usual corridor is about ${x.corridor_m} m each side. Building near it is restricted.`,
      source: P.source,
    });
  }
  const B = p.burial;
  if (B?.status === "inside") {
    s.push("On the map the plot overlaps a burial ground.");
    toc.push({
      title: "Plot overlaps a burial ground",
      detail: "A mapped burial ground or crematorium overlaps the plot. Confirm with the A-Register classification and on site.",
      source: B.source,
    });
  } else if (B?.status === "near") s.push(`A burial ground is within ${distanceText(B.near_m)} of the plot.`);
  for (const w of p.nearby?.warnings || []) {
    s.push(`${w.label} ${w.inside ? "touches the plot" : "about " + distanceText(w.m) + " away"}.`);
    if (w.cat === "landfill")
      toc.push({
        title: `Landfill or dump yard ${w.inside ? "next to the plot" : distanceText(w.m) + " away"}`,
        detail: "Landfills bring smell, flies, groundwater risk and lower resale value. Visit at different times of day.",
        source: p.nearby.source,
      });
  }
  const G = p.groundwater;
  if (G?.status === "ok") s.push(`Groundwater at the nearest observation wells is about ${G.avg_depth_m} m below ground (${G.band}).`);
  const S = p.soil;
  if (S?.status === "ok") {
    s.push(`The soil is estimated as ${S.common.toLowerCase()} (${S.group}), ${S.texture.toLowerCase()} at ${S.depth || "30–60 cm"}.`);
    if (S.risk === "high")
      toc.push({
        title: `${S.common}: get a soil test before building`,
        detail: S.note,
        source: S.source,
      });
  }
  const T = p.tasmac;
  if (T?.status === "ok") {
    const n = T.nearest;
    s.push(
      n.on_plot
        ? "A TASMAC shop is mapped on the plot."
        : `The nearest operating TASMAC shop is ${distanceText(n.distance_m)} ${n.direction} of the plot boundary in a straight line${n.conf !== "ok" ? " (the position of that shop is in doubt)" : ""}.`,
    );
  } else if (T?.status === "none_near") s.push(`No operating TASMAC shop is mapped within ${distanceText(T.look_m)} of the plot.`);
  const Q = f.waqf;
  if (Q?.status === "waqf") {
    s.push("The survey is listed in the Tamil Nadu Waqf Board's lands list.");
    toc.push({
      title: "Listed as Waqf land",
      detail: `${(Q.matches || []).map((m) => (m.waqf_name_en || m.waqf_name) + " (ID " + m.waqf_id + ")").join(", ")} lists survey ${Q.searched?.survey_no} in ${Q.searched?.village}. Waqf property cannot be sold; get a written clearance from the Waqf Board.`,
      source: Q.source,
    });
    steps.push("Ask the Tamil Nadu Waqf Board in writing for a clearance on this survey.");
  } else if (Q?.status === "check")
    toc.push({
      title: "Possible Waqf land entry",
      detail:
        "A Waqf institution lists the same survey number here with a different sub-division, or the village could not be compared. Check the entry on tnwb.tn.gov.in.",
      source: Q.source,
    });
  else if (Q?.status === "clear") s.push("The survey is not in the Waqf Board's lands list.");
  else if (!Q && !ap) steps.push("Check the Tamil Nadu Waqf Board lands list for this survey.");
  const H = f.hrce;
  if (H?.status === "hrce") {
    s.push(ap ? "The survey is listed as temple land on IGRS AP Section 22-A." : "The survey is listed in the Tamil Nadu HR&CE temple lands register.");
    toc.push({
      title: ap ? "Listed as temple land (Section 22-A)" : "Listed as HR&CE temple land",
      detail: `${(H.matches || []).map((m) => (m.temple_name_en || m.temple_name) + " (ID " + m.temple_id + ")").join(", ")} lists survey ${H.searched?.survey_no} in ${H.searched?.village}. Temple property cannot be bought privately.`,
      source: H.source,
    });
    steps.push(
      ap
        ? "Confirm the Section 22-A temple entry at the Sub-Registrar office before paying an advance."
        : "Ask the Tamil Nadu HR&CE Department in writing for a clearance on this survey.",
    );
  } else if (H?.status === "check")
    toc.push({
      title: ap ? "Section 22-A prohibited entry on this survey" : "Possible HR&CE temple land entry",
      detail: ap
        ? "IGRS AP Section 22-A lists a prohibited entry on this survey number (or another sub-division). Confirm details at the Sub-Registrar office."
        : "A temple under HR&CE lists the same survey number here with a different sub-division, or the village could not be compared. Check the entry on hrce.tn.gov.in.",
      source: H.source,
    });
  else if (H?.status === "clear")
    s.push(ap ? "The survey is not in the IGRS AP temple / Section 22-A list." : "The survey is not in the HR&CE temple lands register.");
  else if (!H)
    steps.push(
      ap
        ? "Check temple and Section 22-A prohibited entries for this survey on registration.ap.gov.in."
        : "Check the Tamil Nadu HR&CE temple lands register on hrce.tn.gov.in for this survey.",
    );
  if (!f.fmb) steps.push("Get the FMB sketch and compare its measurements with the plot on the ground.");
  if (sc.checks.find((c) => c.id === "ecourts")?.status === NOT_CHECKED)
    steps.push("Search eCourts for court cases naming the owners in the patta and the EC.");
  steps.push("Confirm the land use and the layout or building approvals before paying an advance.");
  return {
    headline: sc.verdict.label,
    summary: s.join(" "),
    to_confirm: toc,
    next_steps: steps,
    written_by: "",
  };
}
