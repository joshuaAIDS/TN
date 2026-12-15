"""Clip the OSM layers and groundwater wells in backend/data to the baseline demo plots: python tests/fixtures/make_layers.py data tests/fixtures/layers"""
import json
import os
import sys

import shapely
from shapely.geometry import box, shape

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
CX, CY = 78.7468, 10.5088
def win(km):
    d = km / 110.0
    return box(CX - d, CY - d, CX + d, CY + d)

def clip(name, km):
    fc = json.load(open(os.path.join(src, name), encoding="utf-8"))
    radius = km if callable(km) else (lambda p: km)
    feats = [f for f in fc["features"] if f.get("geometry") and shape(f["geometry"]).intersects(win(radius(f["properties"] or {})))]
    fc["features"] = feats
    json.dump(fc, open(os.path.join(out, name), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(name, len(feats), os.path.getsize(os.path.join(out, name)))

clip("water_bodies.geojson", 1.5)
fc = json.load(open(os.path.join(src, "burial_grounds.geojson"), encoding="utf-8"))
fc["features"] = sorted(fc["features"], key=lambda f: shape(f["geometry"]).distance(shapely.Point(CX, CY)))[:3]
json.dump(fc, open(os.path.join(out, "burial_grounds.geojson"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
clip("power_lines.geojson", 1.5)
NEARBY_KM = {"school": 5, "college": 15, "hospital": 15, "clinic": 5, "bus_stand": 15, "railway": 30, "metro": 15, "airport": 150,
             "junction": 40, "it_park": 40, "rail_line": 5, "metro_line": 5, "industrial": 2, "landfill": 3}
clip("amenities.geojson", lambda p: NEARBY_KM.get(p.get("cat"), 0) + 2)
ZONE_KM = {"rail": 2, "railway_land": 2, "aerodrome": 32, "quarry": 4, "military": 3}
clip("osm_zones.geojson", lambda p: ZONE_KM.get(p.get("kind"), 0))
gw = json.load(open(os.path.join(src, "groundwater.json"), encoding="utf-8"))
w = win(20)
gw["wells"] = [x for x in gw["wells"] if w.contains(shapely.Point(x["lon"], x["lat"]))]
json.dump(gw, open(os.path.join(out, "groundwater.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("wells", len(gw["wells"]))


def clip_soil(cells=12):
    """the SoilGrids cells within `cells` (~3 km) of the demo plots, with the transform moved to the clip's corner"""
    import numpy as np
    with np.load(os.path.join(src, "soil", "soil_tn.npz")) as z:
        x0, y0, dx, dy = (float(v) for v in z["transform"])
        r, c = int((y0 - CY) / dy), int((CX - x0) / dx)
        rs, cs = slice(r - cells, r + cells + 1), slice(c - cells, c + cells + 1)
        os.makedirs(os.path.join(out, "soil"), exist_ok=True)
        np.savez_compressed(os.path.join(out, "soil", "soil_tn.npz"),
                            **{k: z[k][rs, cs] for k in ("clay", "sand", "silt", "wrb")},
                            transform=np.array([x0 + cs.start * dx, y0 - rs.start * dy, dx, dy]),
                            wrb_names=z["wrb_names"], source=z["source"])
    print("soil", os.path.getsize(os.path.join(out, "soil", "soil_tn.npz")))


clip_soil()
