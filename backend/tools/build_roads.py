"""Clip national-highway centre lines to the demo district.
Usage: python3 build_roads.py <INDIA_NATIONAL_HIGHWAY.geojson> <data_dir>
Source: github.com/datta07/INDIAN-SHAPEFILES (INDIA/INDIA_NATIONAL_HIGHWAY.geojson)
Output: <data_dir>/highways.geojson  (one MultiLineString per NH number)
"""
import sys, json, collections
import shapely
from shapely.geometry import shape, mapping

src, data = sys.argv[1], sys.argv[2]
# clip to the real district outline (union of village outlines), not a bbox:
# stray mis-coded parcels would otherwise stretch the bbox far outside the district
vill = json.load(open(f"{data}/villages.geojson", encoding="utf-8"))["features"]
big = [shape(f["geometry"]) for f in vill if f["properties"]["n"] >= 20]
clip = shapely.union_all([g.buffer(0.001) for g in big]).buffer(0.002)

by_name = collections.defaultdict(list)
for f in json.load(open(src, encoding="utf-8"))["features"]:
    if not f.get("geometry"):
        continue
    g = shape(f["geometry"])
    if g.intersects(clip):
        name = (f["properties"].get("Name") or "NH ?").strip()
        by_name[name].append(g.intersection(clip))

feats = []
for name, parts in sorted(by_name.items()):
    g = shapely.line_merge(shapely.union_all(parts))
    feats.append({"type": "Feature", "properties": {"name": name, "kind": "National Highway"},
                  "geometry": json.loads(json.dumps(mapping(g)), parse_float=lambda x: round(float(x), 6))})
json.dump({"type": "FeatureCollection", "features": feats}, open(f"{data}/highways.geojson", "w", encoding="utf-8"), separators=(",", ":"))
print(", ".join(f"{f['properties']['name']}" for f in feats))