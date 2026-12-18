import { dmy } from "./dates.js";
import { areaUnits } from "./plot.js";
import { years } from "./years.js";
import { gvFacts } from "./gvFacts.js";
import { ownership } from "./ownership.js";
import { NOT_CHECKED } from "./checkStatus.js";
import { notCovered } from "./checks.js";

/** The facts sent to the summary service: records, check statuses, verdict and score, without owner names. */
export function factsForAI(p, f, sc) {
  const L = f.loans,
    ec = f.ec,
    rw = p.road_widening || {},
    gv = gvFacts(f),
    area = areaUnits(p);
  const count = {};
  (L?.entries || []).forEach((e) => (count[e.kind || "other"] = (count[e.kind || "other"] || 0) + 1));
  return {
    plot: {
      district: p.district,
      taluk: p.taluk,
      village: p.village,
      survey_no: p.survey_no,
      sub_division: p.subdiv || "",
      ...(p.geometry
        ? {
            area_sq_m: Math.round(p.area_sqm),
            area_sq_ft: Math.round(area.sqft),
            area_acres: +area.acres.toFixed(2),
            neighbouring_surveys: p.neighbours,
            boundary_source: "TNGIS digital cadastral map",
          }
        : {
            on_map: false,
            note: "plot not on the map (district not loaded): area, boundary and road widening not checked",
          }),
    },
    encumbrance_certificate: ec
      ? {
          fetched: true,
          source: ec.source === "upload" ? "uploaded by user" : "tnreginet.gov.in",
          registration_office: `${ec.sro} SRO, ${ec.reg_district}`,
          registration_village: ec.reg_village,
          period: `${dmy(ec.from)} to ${dmy(ec.to)}`,
          years: years(ec.from, ec.to),
          nil_ec: ec.nil,
          documents_found: L?.entries?.length ?? null,
          documents_by_type: count,
          loans: (L?.loans || []).map((l) => ({
            doc_no: l.doc_no,
            date: l.date,
            type: l.nature,
            amount: l.amount,
            status: l.status,
            closed_by: l.closed_by,
          })),
          receipts_without_matching_loan: L?.unmatched_closers || [],
          read_by: L?.method || "",
        }
      : { fetched: false },
    road_widening: {
      status: rw.status || "not checked",
      corridors: (rw.corridor || []).map((h) => ({
        road: h.road,
        distance_m: h.distance_m,
        pct_in_60m_row: h.pct_60,
        area_in_60m_row_sq_m: h.area_60_m2,
      })),
      notices: (rw.notices || []).map((n) => ({
        project: n.project,
        act: n.act_section,
        notification: n.notification_no,
        date: n.date,
      })),
      nearest_nh: rw.nearest_nh || null,
      method: rw.method || "",
      sources: rw.sources_checked || [],
    },
    patta: f.patta
      ? {
          read: true,
          source: f.patta.source === "upload" ? "uploaded by user" : "eservices.tn.gov.in",
          land_type: f.patta.fields?.["Land type"] || "",
          survey_rows: (f.patta.rows || []).length
            ? Math.max(0, f.patta.rows.length - (f.patta.source === "upload" ? 1 : 0))
            : 0,
        }
      : { read: false },
    fmb_sketch: { fetched: !!f.fmb },
    water_bodies: p.water
      ? {
          status: p.water.status,
          overlaps: (p.water.inside || []).map((x) => ({ kind: x.kind, pct_of_plot: x.pct })),
          near: (p.water.near || []).map((x) => ({ kind: x.kind, distance_m: x.distance_m })),
          source: p.water.source || "",
        }
      : { status: "not checked" },
    ht_power_line: p.power
      ? {
          status: p.power.status,
          crossing_kv: (p.power.crosses || []).map((x) => x.kv),
          corridor_kv: (p.power.corridor || []).map((x) => x.kv),
          towers_on_plot: p.power.towers_on_plot || 0,
        }
      : { status: "not checked" },
    government_facilities_km: f.tngis?.facilities
      ? Object.fromEntries(
          Object.entries(f.tngis.facilities)
            .filter(([, v]) => v.length)
            .map(([k, v]) => [k, v[0].km]),
        )
      : { status: "not checked" },
    nearby_km:
      p.nearby?.status === "ok"
        ? Object.fromEntries(Object.entries(p.nearby.places).map(([k, v]) => [k, v.items[0]?.km]))
        : { status: "not checked" },
    nuisance:
      p.nearby?.status === "ok"
        ? (p.nearby.warnings || []).map((w) => ({ what: w.cat, distance_m: w.m }))
        : [],
    burial_ground: p.burial
      ? { status: p.burial.status, near_m: (p.burial.near || []).map((x) => x.distance_m) }
      : { status: "not checked" },
    tasmac_shops:
      p.tasmac && p.tasmac.status !== "not_loaded"
        ? {
            status: p.tasmac.status,
            nearest_operating_shop_m: p.tasmac.nearest ? p.tasmac.nearest.distance_m : null,
            nearest_direction: p.tasmac.nearest ? p.tasmac.nearest.direction : "",
            nearest_position_in_doubt: p.tasmac.nearest ? p.tasmac.nearest.conf !== "ok" : false,
            operating_shops_within_m: p.tasmac.within,
            straight_line_from_plot_boundary: true,
          }
        : { status: "not checked" },
    groundwater:
      p.groundwater?.status === "ok"
        ? {
            avg_depth_m: p.groundwater.avg_depth_m,
            band: p.groundwater.band,
            wells: p.groundwater.wells.map((w) => ({
              distance_km: w.distance_km,
              depth_m: w.depth_m,
              date: w.date,
              change_m: w.change_m,
            })),
          }
        : { status: p.groundwater?.status || "not checked" },
    soil:
      p.soil?.status === "ok"
        ? {
            group: p.soil.group,
            common_name: p.soil.common,
            texture: p.soil.texture,
            clay_pct: p.soil.clay_pct,
            risk_for_building: p.soil.risk,
            estimate_distance_m: p.soil.distance_m,
            note: "250 m SoilGrids estimate, not a soil test",
          }
        : { status: p.soil?.status || "not checked" },
    plot_shape:
      p.shape?.status === "ok"
        ? {
            shape: p.shape.label,
            length_m: p.shape.length_m,
            width_m: p.shape.width_m,
            tilt_from_north_deg: p.shape.tilt_deg,
            sides_face: p.shape.sides.map((x) => x.faces),
            likely_road_side: p.shape.likely_front,
            note: "from the map outline",
          }
        : { status: "not measured" },
    guideline_value: gv ? { text: gv.text, classification: gv.cls || "", from: gv.from } : { checked: false },
    waqf: f.waqf
      ? {
          status: f.waqf.status,
          matches: (f.waqf.matches || []).length,
          possible: (f.waqf.check || []).length,
          institutions_checked: f.waqf.institutions_checked,
          institutions_found: f.waqf.institutions_found,
        }
      : { checked: false },
    hrce_temple_lands: f.hrce
      ? {
          status: f.hrce.status,
          matches: (f.hrce.matches || []).length,
          possible: (f.hrce.check || []).length,
          institutions_checked: f.hrce.institutions_checked,
          institutions_found: f.hrce.institutions_found,
        }
      : { checked: false },
    a_register: f.areg
      ? {
          read: true,
          verdict: f.areg.land?.verdict || "unknown",
          land_types: f.areg.land?.labels || [],
        }
      : { read: false },
    ownership: (() => {
      const o = ownership(f);
      return {
        patta_owner_known: !!o.pattaOwner,
        ec_transfers: o.transfers.length,
        ec_names_read: o.ecNames,
        patta_matches_latest_ec_buyer: o.match,
      };
    })(),
    not_checked_by_this_tool: [
      ...sc.checks.filter((c) => c.status === NOT_CHECKED).map((c) => c.label),
      ...notCovered(sc.checks).map((n) => n.label),
    ],
    checks: sc.checks.map(({ id, label, status, severity, factFinding }) => ({ id, label, status, severity, finding: factFinding })),
    verdict: { label: sc.verdict.label, reasons: sc.verdict.factReasons },
    risk_score: {
      total: sc.total,
      level: sc.level,
      parts: sc.cats.map((c) => `${c.name} ${c.pts}/${c.max} (${c.note})`),
    },
  };
}
