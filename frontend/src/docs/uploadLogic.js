// Logic of the "Upload an EC or Patta" flow: read the place from the document, find the plot, build the facts.
import { DS } from "../lib/dataSource.js";
import { nameKey, sim } from "../lib/names.js";
import { showParcel } from "../map/navigation.js";

/** true when the document lists no surveys, or one of them (ignoring the /subdivision) is `s` */
export const sameSurvey = (list, s) =>
  !list ||
  !list.length ||
  list.some(
    (x) => String(x).split("/")[0].trim().toUpperCase() === String(s).trim().toUpperCase(),
  );

/** village / survey written in the uploaded document */
export function docPlace(r) {
  if (r.kind === "ec") {
    const e = r.ec || {};
    return {
      village: e.reg_village || "",
      village_en: e.reg_village_en || "",
      district: "",
      survey: String(e.survey || "").split(/[ ,]+/)[0] || "",
      all_surveys: e.survey || "",
    };
  }
  const f = r.patta?.fields || {};
  return {
    village: f.Village || "",
    district: f.District || "",
    taluk: f.Taluk || "",
    survey: (r.patta?.surveys || [])[0] || "",
  };
}

/** score the map's villages against the document's village name, best first */
export function scoreVillages(list, doc) {
  const q = nameKey(doc.village).slice(0, 5) || doc.village.slice(0, 4);
  return list
    .map((v) => ({
      ...v,
      score:
        sim(v.name, doc.village) +
        (doc.district && sim(v.district || "", doc.district) > 0.8 ? 0.15 : 0) +
        (doc.taluk && sim(v.taluk || "", doc.taluk) > 0.8 ? 0.1 : 0),
    }))
    .filter((v) => v.score > 0.55 || nameKey(v.name).startsWith(q))
    .sort((a, b) => b.score - a.score);
}

/** the village to take without asking, or null when the person has to choose */
function confidentVillage(scored, doc) {
  const best = scored[0];
  return best &&
    best.score >= 0.9 &&
    doc.survey &&
    (scored.length === 1 || best.score - scored[1].score > 0.05)
    ? best
    : null;
}

/**
 * Find the survey in a village (with a fallback to the base survey "12" for "12/3"), fly the map there and select
 * it. Returns the ParcelInfo or null.
 */
export async function findAndShow(villageCode, survey) {
  const base = String(survey).split("/")[0].trim();
  let parcel = null;
  try {
    parcel =
      (await DS.findParcel(villageCode, survey)) ||
      (base !== survey ? await DS.findParcel(villageCode, base) : null);
  } catch {
    parcel = null;
  }
  if (parcel) showParcel(parcel);
  return parcel;
}

/**
 * search the map's village list (spellings differ: Vilathuppatty / Vilathuppatti), then the survey.
 * `deps` is only for tests.
 * @returns {{parcel, candidates}}
 */
export async function locatePlot(doc, deps = {}) {
  const search = deps.searchVillages || DS.searchVillages;
  const find = deps.findAndShow || findAndShow;
  if (!doc.village) return { parcel: null, candidates: [] };
  let list = [];
  for (const term of [doc.village, doc.village.slice(0, 6), doc.village.slice(0, 4)]) {
    try {
      list = await search(term);
    } catch {
      list = [];
    }
    if (list.length) break;
  }
  const scored = scoreVillages(list, doc);
  const best = confidentVillage(scored, doc);
  if (best) {
    const parcel = await find(best.code, doc.survey);
    if (parcel) return { parcel, candidates: scored };
  }
  return { parcel: null, candidates: scored.slice(0, 6) };
}

/** the stand-in plot for a report made from the document only (not on the map: no id, no geometry) */
export function docOnlyParcel(doc, r) {
  const sv = String(doc.survey || "").trim();
  return {
    id: null,
    geometry: null,
    road_widening: null,
    neighbours: [],
    rev_codes: {},
    survey_no: sv.split("/")[0] || "–",
    subdiv: sv.includes("/") ? sv.split("/").slice(1).join("/") : "",
    village: doc.village || "–",
    taluk: doc.taluk || "",
    district: doc.district || "",
    sro: r.ec?.sro || "",
    village_en: doc.village_en || "",
    all_surveys: doc.all_surveys || "",
  };
}

/** what an uploaded document adds to the report (facts patch). `when` is only for tests. */
export function factsFromUpload(r, p, when = new Date().toISOString()) {
  if (r.kind === "ec") {
    const e = r.ec || {};
    return {
      ec: {
        source: "upload",
        filename: r.filename,
        when,
        nil: !!e.nil,
        pdf: true,
        download_url: r.download_url,
        message: e.nil ? "No Documents registered during the Search Period." : "",
        zone: "",
        reg_district: "",
        sro: e.sro || "",
        reg_village: e.reg_village || "",
        from: e.from || "",
        to: e.to || "",
        survey: e.survey || p.survey_no,
        subdiv: "",
      },
      loans: r.loans,
    };
  }
  const P = r.patta || {};
  return {
    patta: {
      source: "upload",
      filename: r.filename,
      when,
      fields: P.fields || {},
      rows: P.rows || [],
      surveys: P.surveys || [],
      method: r.method,
    },
  };
}
