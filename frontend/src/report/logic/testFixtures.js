// Realistic plot / facts fixtures shared by the logic tests.
export const ecOpen = {
  survey: "123/2",
  subdiv: "2",
  sro: "Ambattur",
  reg_district: "Chennai North",
  reg_village: "Ambattur",
  from: "1994-01-01",
  to: "2024-06-30",
  nil: false,
  source: "tnreginet",
};
export const loansOpen = {
  open_loans: 2,
  method: "ai:claude (claude-sonnet-5-5)",
  verdict: "2 loans open",
  unmatched_closers: ["1234/2001"],
  entries: [
    { doc_no: "100/1999", date: "01/02/1999", nature: "Sale deed", kind: "sale", executant: "Thiru Ramasamy S/o Kannan", claimant: "Murugan Selvam" },
    { doc_no: "200/2005", date: "11/05/2005", nature: "Mortgage", kind: "loan", executant: "Murugan Selvam", claimant: "State Bank", amount: "500,000" },
    { doc_no: "300/2010", date: "11/05/2010", nature: "Mortgage", kind: "loan", executant: "Murugan Selvam", claimant: "HDFC", amount: "900000" },
    { doc_no: "400/2012", date: "03/03/2012", nature: "Settlement deed", kind: "settlement", executant: "Murugan Selvam", claimant: "Anitha Murugan" },
    { doc_no: "500/2015", date: "03/03/2015", nature: "Receipt", kind: "loan closed", executant: "ICICI", claimant: "Murugan" },
  ],
  loans: [
    { doc_no: "200/2005", date: "11/05/2005", nature: "Mortgage", amount: "500,000", status: "open", claimant: "State Bank", closed_by: [] },
    { doc_no: "300/2010", date: "11/05/2010", nature: "Mortgage", amount: "900000", status: "open", claimant: "HDFC", closed_by: [] },
    { doc_no: "150/2000", date: "", nature: "Mortgage", status: "closed", claimant: "LIC", closed_by: ["160/2003"] },
  ],
};
export const ecNil = { ...ecOpen, nil: true, from: "2014-01-01", to: "2024-06-30", message: "No Documents registered" };
export const loansNil = { open_loans: 0, entries: [], loans: [], unmatched_closers: [], method: "rules" };
export const loansClosed = {
  open_loans: 0,
  entries: [{ doc_no: "1/1", date: "d", nature: "Gift deed", kind: "gift", executant: "A Kumar", claimant: "B Kumar" }],
  loans: [{ doc_no: "2/2", date: "x", nature: "Mortgage", status: "closed", closed_by: ["3/3"] }],
};

export const rwNotified = {
  status: "notified",
  notices: [{ survey_no: "123", project: "NH-48 widening", act_section: "3A", notification_no: "S.O.1", date: "2020-01-01", area_to_acquire_m2: 450 }],
  corridor: [],
  sources_checked: ["Gazette"],
  method: "m",
};
export const rwCorridor = {
  status: "corridor",
  corridor: [
    { road: "NH-48", distance_m: 12, area_60_m2: 1500.6, pct_60: 41, area_45_m2: 900 },
    { road: "NH-44", distance_m: 20, area_60_m2: 100, pct_60: 5, area_45_m2: 10 },
  ],
  notices: [],
  nearest_nh: { road: "NH-48", distance_m: 12 },
  method: "60 m ROW model",
  sources_checked: ["NH centre lines"],
};
export const rwClear = { status: "clear", corridor: [], notices: [], nearest_nh: { road: "NH-32", distance_m: 3400 }, sources_checked: ["NH centre lines", "Gazette"] };

export const basePlot = {
  id: 987,
  geometry: { type: "Polygon", coordinates: [[[80, 13], [80.001, 13], [80.001, 13.001], [80, 13]]] },
  district: "Chennai",
  taluk: "Ambattur",
  village: "Ambattur",
  survey_no: "123",
  subdiv: "2",
  area_sqm: 1234.56,
  neighbours: ["122", "124"],
  lgd: 4001,
  centroid: [80, 13],
};
export const plot = (extra = {}) => ({ ...basePlot, ...extra });
export const docPlot = { district: "Salem", taluk: "Attur", village: "Kamalapuram", survey_no: "55", subdiv: "", id: null };

export const waterInside = {
  status: "inside",
  near_m: 100,
  inside: [{ kind: "tank", name: "Big Eri", overlap_m2: 3200.7, pct: 35 }],
  near: [],
  source: "Water bodies map",
};
export const waterSmall = { status: "inside", near_m: 100, inside: [{ kind: "pond", overlap_m2: 12, pct: 2 }], near: [], source: "W" };
export const waterNear = { status: "near", near_m: 100, inside: [], near: [{ kind: "canal", distance_m: 40 }], source: "W" };
export const waterClear = { status: "clear", near_m: 100, inside: [], near: [], source: "W" };
export const powerCross = {
  status: "crosses",
  look_m: 200,
  crosses: [{ kv: 110, kind: "line", length_m: 80 }],
  corridor: [],
  near: [],
  towers_on_plot: 1,
  source: "OSM power",
};
export const powerCorr = {
  status: "corridor",
  look_m: 200,
  crosses: [],
  corridor: [{ kv: 33, kind: "line", distance_m: 9, corridor_m: 15 }],
  near: [],
  towers_on_plot: 0,
  source: "OSM power",
};
export const burialInside = { status: "inside", near_m: 100, inside: [{ kind: "burial ground", overlap_m2: 500, pct: 20 }], near: [], source: "B" };
export const burialSmall = { status: "inside", near_m: 100, inside: [{ kind: "cemetery", overlap_m2: 5, pct: 1 }], near: [], source: "B" };
export const burialNear = { status: "near", near_m: 100, inside: [], near: [{ kind: "cemetery", distance_m: 60 }], source: "B" };
export const nearbyOk = {
  status: "ok",
  source: "OpenStreetMap",
  places: {
    school: { label: "School", items: [{ km: 0.4, name: "GHS" }, { km: 1.2 }] },
    hospital: { label: "Hospital", items: [{ km: 2.5, name: "GH" }] },
    landfill: { label: "Landfill", items: [{ km: 0.8, name: "Dump" }] },
  },
  warnings: [
    { cat: "landfill", label: "Landfill / dump yard", m: 800, inside: false },
    { cat: "industrial", label: "Industrial area", m: 0, inside: true },
  ],
};
export const nearbyClean = { status: "ok", source: "OSM", places: {}, warnings: [] };
export const gwDeep = {
  status: "ok",
  avg_depth_m: 28.4,
  band: "deep",
  source: "CGWB",
  wells: [{ distance_km: 3.2, depth_m: 30.1, date: "2023-11", change_m: 1.5, change_note: "since last year" }, { distance_km: 4, depth_m: 26.7, date: "", change_m: null }],
};
export const gwNone = { status: "no_wells", note: "No well nearby" };
export const tasmacNear = {
  status: "ok",
  look_m: 5000,
  nearest: { distance_m: 320, direction: "NE", conf: "ok", no: "1234", taluk: "Ambattur", on_plot: false, warn: [] },
  within: { 500: 1, 1000: 3, 2000: 5, 5000: 12 },
  other: { within_1000: 1 },
};
export const tasmacDoubt = {
  status: "ok",
  look_m: 5000,
  nearest: { distance_m: 1500, direction: "S", conf: "low", no: "9", taluk: "T", on_plot: false, warn: ["geocoded"] },
  within: { 500: 0, 1000: 0, 2000: 2, 5000: 4 },
  other: { within_1000: 0 },
};
export const tasmacOnPlot = { ...tasmacNear, nearest: { ...tasmacNear.nearest, on_plot: true, distance_m: 0 } };
export const tasmacNone = { status: "none_near", look_m: 5000, nearest: null, within: { 500: 0, 1000: 0, 2000: 0, 5000: 0 }, other: { within_1000: 0 } };

export const patta = { fields: { "Owner(s)": "Murugan Selvam", "Land type": "Dry" }, surveys: ["123/2"], rows: [["a", "b", "c"], ["d", "e", "f"]], source: "eservices", when: "2024-01-01" };
export const pattaUpload = { ...patta, source: "upload", fields: { "Owner(s)": "Thiru Kamal Raj" } };
export const pattaOther = { fields: { "Owner(s)": "Gopal Krishnan" }, surveys: ["99"], rows: [], source: "tngis" };
export const fmb = { pdf_url: "/x.pdf", when: "2024-01-01", source: "tngis" };
export const areg = (verdict, flags = [], labels = []) => ({ source: "areg", when: "2024-01-01", land: { verdict, flags, labels } });
export const waqf = (status, extra = {}) => ({
  status,
  matches: status === "waqf" ? [{ waqf_name_en: "Jamia Masjid", waqf_id: "W1", survey: "123" }] : [],
  check: status === "check" ? [{ waqf_name: "Dargah", waqf_id: "W2", survey: "123" }] : [],
  institutions_checked: 4,
  institutions_found: 5,
  searched: { village: "Ambattur", survey_no: "123" },
  source: "tnwb.tn.gov.in",
  ...extra,
});
export const tngis = {
  facilities: { School: [{ name: "GHS", km: 0.5 }], "Primary Health Centre": [{ name: "PHC", km: 1.4 }], "Police Station": [], Hospital: [{ name: "GH", km: 3.1 }] },
  guideline: "Rs. 1,250 per sq.ft. residential",
  info: { ulpin: "U1", subdiv: "2" },
  when: "2024-01-01",
};
export const guidelineOk = {
  status: "success",
  exact_subdiv: true,
  source: "tnreginet",
  stamp_duty_pct: 7,
  reg_fee_pct: 2,
  best: { value_british: "Rs.1,500/sq.ft", value_metric: "Rs.16,146/sq.m", classification: "Residential", effective_from: "2023-04-01", survey: "123/2" },
};

export const fixtures = {
  "no facts, bare plot": [plot(), {}],
  "document-only plot, no facts": [docPlot, {}],
  "document-only plot with EC + patta": [docPlot, { ec: ecNil, loans: loansNil, patta: pattaUpload }],
  "EC with open loans, patta mismatch": [plot({ road_widening: rwClear }), { ec: ecOpen, loans: loansOpen, patta: pattaOther }],
  "EC with open loans, patta match, fmb": [plot({ road_widening: rwClear }), { ec: ecOpen, loans: loansOpen, patta: { ...patta, fields: { "Owner(s)": "Anitha M" } }, fmb }],
  "nil EC": [plot({ road_widening: rwClear }), { ec: ecNil, loans: loansNil, patta }],
  "EC without loan check": [plot(), { ec: ecOpen }],
  "EC closed loans only": [plot({ road_widening: rwClear }), { ec: { ...ecOpen, to: "2010-01-01", from: "2000-01-01" }, loans: loansClosed }],
  "EC with only unmatched closers": [plot(), { ec: ecOpen, loans: { open_loans: 0, entries: [], loans: [], unmatched_closers: ["9/9"] } }],
  "road notified": [plot({ road_widening: rwNotified }), { ec: ecNil, loans: loansNil }],
  "road corridor": [plot({ road_widening: rwCorridor }), {}],
  "road clear + power crossing": [plot({ road_widening: rwClear, power: powerCross }), {}],
  "road corridor + power corridor": [plot({ road_widening: rwCorridor, power: powerCorr }), {}],
  "power corridor alone": [plot({ power: powerCorr }), {}],
  "water inside big, no areg": [plot({ road_widening: rwClear, water: waterInside }), { patta }],
  "water inside big, areg private": [plot({ water: waterInside }), { patta, areg: areg("private") }],
  "water inside small, areg private": [plot({ water: waterSmall }), { patta, areg: areg("private") }],
  "water inside small, no areg": [plot({ water: waterSmall }), {}],
  "water near": [plot({ water: waterNear }), { patta }],
  "water clear": [plot({ water: waterClear }), { patta }],
  "burial inside big": [plot({ burial: burialInside }), { patta }],
  "burial inside small": [plot({ burial: burialSmall }), { patta }],
  "burial near": [plot({ burial: burialNear }), { patta }],
  "burial inside, areg private": [plot({ burial: burialInside }), { patta, areg: areg("private") }],
  "groundwater deep": [plot({ groundwater: gwDeep }), {}],
  "groundwater none": [plot({ groundwater: gwNone }), {}],
  "TASMAC near": [plot({ tasmac: tasmacNear }), {}],
  "TASMAC position in doubt": [plot({ tasmac: tasmacDoubt }), {}],
  "TASMAC on plot": [plot({ tasmac: tasmacOnPlot }), {}],
  "TASMAC none near": [plot({ tasmac: tasmacNone }), {}],
  "TASMAC not loaded": [plot({ tasmac: { status: "not_loaded" } }), {}],
  "nearby with landfill + industrial": [plot({ nearby: nearbyOk }), {}],
  "nearby clean": [plot({ nearby: nearbyClean }), {}],
  "A-register restricted (temple + water)": [plot(), { patta, areg: areg("restricted", ["temple", "private", "water_body"], ["Temple land", "Patta", "Water body"]) }],
  "A-register restricted, plus big water": [plot({ water: waterInside }), { patta, areg: areg("restricted", ["poramboke"], ["Poramboke"]) }],
  "A-register check": [plot(), { areg: areg("check", ["x"], ["Other"]) }],
  "A-register private": [plot(), { patta, areg: areg("private") }],
  "A-register unknown, no land": [plot(), { areg: { source: "tslr", when: "2024-01-01" } }],
  "Waqf listed": [plot(), { patta, waqf: waqf("waqf") }],
  "Waqf check": [plot(), { waqf: waqf("check") }],
  "Waqf clear": [plot(), { patta, waqf: waqf("clear") }],
  "tngis facts with guideline + facilities": [plot({ nearby: nearbyOk }), { patta: { ...patta, source: "tngis" }, tngis }],
  "tnreginet guideline": [plot(), { guideline: guidelineOk, tngis }],
  "owners: thiru/s-o prefixes match": [
    plot(),
    {
      patta: { fields: { "Owner(s)": "Thiru. Anbu S/o Raman" }, rows: [] },
      ec: ecOpen,
      loans: { open_loans: 0, loans: [], entries: [{ nature: "Sale deed", kind: "sale", doc_no: "1", executant: "X", claimant: "Anbu Raman Kumar" }] },
    },
  ],
  "owners: transfers but no names": [
    plot(),
    { patta, ec: ecOpen, loans: { open_loans: 0, loans: [], entries: [{ nature: "Sale deed", kind: "sale", doc_no: "1" }] } },
  ],
  "owners: Tamil names": [
    plot(),
    {
      patta: { fields: { "Owner(s)": "முருகன் செல்வம்" }, rows: [] },
      ec: ecNil,
      loans: { open_loans: 0, loans: [], entries: [{ nature: "கிரய ஆவணம்", kind: "other", doc_no: "1", executant: "A", claimant: "செல்வம் முருகன்" }] },
    },
  ],
  "everything bad": [
    plot({ road_widening: rwNotified, power: powerCross, water: waterInside, burial: burialInside, nearby: nearbyOk, groundwater: gwDeep, tasmac: tasmacNear }),
    { ec: ecOpen, loans: loansOpen, patta: pattaOther, areg: areg("restricted", ["temple"], ["Temple land"]), waqf: waqf("waqf"), tngis },
  ],
  "everything good": [
    plot({ road_widening: rwClear, water: waterClear, burial: { status: "clear", near_m: 100, inside: [], near: [] }, nearby: nearbyClean, power: { status: "clear" }, tasmac: tasmacNone }),
    { ec: { ...ecOpen, to: "2024-06-30" }, loans: loansClosed, patta: { ...patta, fields: { "Owner(s)": "B Kumar" } }, fmb, areg: areg("private"), waqf: waqf("clear"), guideline: guidelineOk },
  ],
};
