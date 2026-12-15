// Find your SRO: rows to show from /api/docs/ec/find-village (pure, no React).
// Each match: zone, registration district, SRO and village, from the TNREGINET village lists cached by the fetcher.

const cleanSro = (s) => String(s ?? "").replace(/_/g, " ").trim();

/** the matches as table rows: the best match (in the hinted district if any, else the closest name) marked */
export function sroRows(res) {
  const matches = res?.matches || [];
  const seen = new Set();
  const rows = [];
  for (const m of matches) {
    const key = `${m.zone_code}|${m.district_code}|${m.sro_code}|${m.village_code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ key, village: m.village, sro: cleanSro(m.sro), district: m.district, zone: m.zone, score: m.score, inDistrict: !!m.in_hint_district });
  }
  rows.sort((a, b) => Number(b.inDistrict) - Number(a.inDistrict) || b.score - a.score);
  if (rows.length) rows[0].best = true;
  return rows;
}
