"""Build demo data for one district from the TN cadastral GeoParquet.
Outputs into gl-viewer/data/:
  parcels.parquet   – survey polygons (WKB) + codes
  villages.geojson  – village outlines (dissolved from parcels, simplified)
  names.json        – LGD code -> English names (district, taluk, village)
Usage: python build_demo_data.py <districts.parquet> <lgd_village_directory.csv> <out_dir>
(Normally run for you by tools/add_district.py.)
"""
import sys, csv, json, os, collections
import pyarrow.parquet as pq
import shapely
from shapely.geometry import mapping

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(here))
import states as S  # noqa: E402

src, lgd_csv, out = sys.argv[1], sys.argv[2], sys.argv[3]
state = S.resolve_state(sys.argv[4] if len(sys.argv) > 4 else None)
lgd_state = S.state_config(state)["lgd_state"]
os.makedirs(out, exist_ok=True)

t = pq.read_table(src)
rows = t.drop_columns(["geometry"]).to_pylist()
geoms = shapely.from_wkb(t.column("geometry").to_pylist())
geoms = shapely.make_valid(geoms)

# names from LGD
names = {"district": {}, "taluk": {}, "village": {}}
with open(lgd_csv, newline="", encoding="utf-8") as f:
    for r in csv.DictReader(f):
        if r["State Name(In English)"].strip().upper() != lgd_state:
            continue
        names["district"][r["District code"]] = r["District Name(In English)"].title()
        names["taluk"][r["Subdistrict code"]] = r["Subdistrict Name(In English)"].title()
        names["village"][r["Village code"]] = r["Village Name(In English)"].title()

# Villages whose LGD code is missing or a placeholder (Chennai city: "111111" for ~149k plots) still
# carry the revenue codes (district / taluk / village). Give them a stable code of their own so each one
# is searchable. Names: village_names_override.json if present, else a generic label.
data_dir = S.resolve_data_dir(os.path.dirname(here), state)
candidates = [
    os.path.join(out, "village_names_override.json"),
    os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(out))), "village_names_override.json"),
    os.path.join(data_dir, "village_names_override.json"),
]
override_path = next((p for p in candidates if os.path.exists(p)), os.path.join(data_dir, "village_names_override.json"))
overrides = json.load(open(override_path, encoding="utf-8")) if os.path.exists(override_path) else {}
for k, v in overrides.items():
    if k.startswith("AP") and "M" in k[2:]:
        names["taluk"].setdefault(k, v)
    else:
        names["village"].setdefault(k, v)
cols = set(t.column_names)
remapped = collections.Counter()
if {"district_code", "taluk_code", "village_code"} <= cols:
    for r in rows:
        code = r.get("lgd_village_code")
        if code and code in names["village"]:
            continue
        dc, tc, vc = (str(r.get(k) or "").split("/")[0].strip() for k in ("district_code", "taluk_code", "village_code"))
        if not (dc and tc and vc):
            continue
        new_code = f"TN{dc.zfill(2)}{tc.zfill(2)}{vc.zfill(3)}"
        r["lgd_village_code"] = new_code
        remapped[new_code] += 1
        if new_code not in names["village"]:
            taluk = names["taluk"].get(r.get("lgd_taluk_code") or "") or f"taluk {tc}"   # blank names in the LGD list too
            names["village"][new_code] = overrides.get(new_code) or f"{taluk} · village {vc} (rev. {dc}/{tc}/{vc})"
    if remapped:
        import pyarrow as pa
        t = t.set_column(t.column_names.index("lgd_village_code"), "lgd_village_code",
                         pa.array([r["lgd_village_code"] for r in rows], type=pa.string()))
        print(f"{sum(remapped.values())} parcels in {len(remapped)} villages had no valid LGD code; "
              f"named from TN revenue codes ({sum(1 for c in remapped if c in overrides)} from village_names_override.json)")

# village outlines
by_v = collections.defaultdict(list)
v_dist = collections.defaultdict(collections.Counter)
for r, g in zip(rows, geoms):
    if r["lgd_village_code"]:
        by_v[r["lgd_village_code"]].append(g)
        v_dist[r["lgd_village_code"]][r["lgd_district_code"]] += 1
feats = []
bad = [c for c in by_v if c not in names["village"]]
for c in bad:          # invalid / unknown LGD codes (e.g. "0"): keep parcels clickable, no village outline
    by_v.pop(c)
for code, gs in by_v.items():
    u = shapely.union_all(shapely.buffer(gs, 0.00001)).buffer(-0.00001).simplify(0.00004)
    if u.is_empty:                       # a village of tiny slivers can vanish when tidied: use the plain union
        u = shapely.union_all(gs)
    if u.is_empty:
        continue
    c = u.representative_point()
    feats.append({"type": "Feature",
                  "properties": {"code": code, "name": names["village"].get(code, code), "n": len(gs),
                                 "d": v_dist[code].most_common(1)[0][0],
                                 "lng": round(c.x, 6), "lat": round(c.y, 6)},
                  "geometry": json.loads(json.dumps(mapping(u)), parse_float=lambda x: round(float(x), 6))})
json.dump({"type": "FeatureCollection", "features": feats}, open(f"{out}/villages.geojson", "w", encoding="utf-8"), separators=(",", ":"))

used = {"district": {r["lgd_district_code"] for r in rows}, "taluk": {r["lgd_taluk_code"] for r in rows},
        "village": set(by_v)}
json.dump({k: {c: names[k].get(c, c) for c in used[k] if c} for k in used}, open(f"{out}/names.json", "w", encoding="utf-8"),
          ensure_ascii=False, indent=0)

pq.write_table(t, f"{out}/parcels.parquet")
print(f"{len(rows)} parcels, {len(by_v)} villages ({len(bad)} invalid village codes skipped: {bad[:5]})")