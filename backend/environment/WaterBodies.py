import os


from .constants import LOOK_M, NEAR_M
from .deg import _deg, _deg_box
from .load_fc import read_fc_lazy
from .m_per_deg import _m_per_deg

MIN_SHARE = 0.02          # an outline covering less of the plot than this is a boundary mismatch, not an overlap


class WaterBodies:
    """Lakes, tanks, ponds, reservoirs, rivers and canals from data/water_bodies.geojson."""

    def __init__(self, data_dir):
        # 199k features: kept as WKB and decoded per candidate (619 MB as shapes, ~120 MB this way)
        self.geoms, self.props, self.tree, meta = read_fc_lazy(os.path.join(data_dir, "water_bodies.geojson"))
        self.source = meta.get("source") or "OpenStreetMap water features"

    def stats(self):
        return f"{len(self.geoms):,} water features" if self.tree else "not loaded (run tools/build_water.py)"

    def check(self, g):
        if not self.tree:
            return {"status": "not_loaded", "note": "Water body data is not loaded on this server (tools/build_water.py)."}
        lat = g.centroid.y
        a_lat, a_lon = _m_per_deg(lat)
        to_m2 = a_lat * a_lon
        plot_m2 = g.area * to_m2 or 1
        one_m = _deg(1, lat)
        inside, near, nearest = [], [], None
        for j in self.tree.query(_deg_box(g, LOOK_M, lat)):
            w, pr = self.geoms[j], self.props[j]
            item = {"name": pr.get("name") or "", "kind": pr.get("kind") or "water body"}
            if w.geom_type in ("Polygon", "MultiPolygon") and g.intersects(w):
                ov = g.intersection(w).area * to_m2
                if ov / plot_m2 >= MIN_SHARE:
                    inside.append({**item, "overlap_m2": round(ov), "pct": round(100 * ov / plot_m2, 1)})
                    continue
            d_m = round(g.distance(w) / one_m)
            if d_m > LOOK_M:              # the index window is a square; keep the real radius only
                continue
            if d_m <= NEAR_M:
                near.append({**item, "distance_m": d_m})
            if nearest is None or d_m < nearest["distance_m"]:
                nearest = {**item, "distance_m": d_m}
        status = "inside" if inside else "near" if near else "clear"
        return {"status": status, "inside": inside[:5], "near": sorted(near, key=lambda x: x["distance_m"])[:5],
                "nearest": nearest, "near_m": NEAR_M, "source": self.source}
