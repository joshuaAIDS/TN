import os

from .deg import _deg, _deg_box
from .load_fc import _load_fc
from .m_per_deg import _m_per_deg


class BurialGrounds:
    """Cemeteries, burial grounds and crematoria from data/burial_grounds.geojson."""
    NEAR_M = 100      # local building rules set buffers around burial grounds
    MIN_SHARE = 0.02

    def __init__(self, data_dir):
        self.geoms, self.props, self.tree, self.source = _load_fc(os.path.join(data_dir, "burial_grounds.geojson"))

    def stats(self):
        return f"{len(self.geoms):,} burial grounds" if self.tree else "not loaded (run tools/build_osm_layers.py)"

    def check(self, g):
        if not self.tree:
            return {"status": "not_loaded", "note": "Burial ground data is not loaded on this server (tools/build_osm_layers.py)."}
        lat = g.centroid.y
        a_lat, a_lon = _m_per_deg(lat)
        to_m2 = a_lat * a_lon
        plot_m2 = g.area * to_m2 or 1
        one_m = _deg(1, lat)
        inside, near = [], []
        for j in self.tree.query(_deg_box(g, self.NEAR_M, lat)):
            b, pr = self.geoms[j], self.props[j]
            item = {"name": pr.get("name", ""), "kind": pr.get("kind", "burial ground")}
            if b.geom_type in ("Polygon", "MultiPolygon") and g.intersects(b):
                ov = g.intersection(b).area * to_m2
                if ov / plot_m2 >= self.MIN_SHARE:
                    inside.append({**item, "overlap_m2": round(ov), "pct": round(100 * ov / plot_m2, 1)})
                    continue
            d = round(g.distance(b) / one_m)
            if d <= self.NEAR_M:
                near.append({**item, "distance_m": d})
        status = "inside" if inside else "near" if near else "clear"
        return {"status": status, "inside": inside[:3], "near": sorted(near, key=lambda x: x["distance_m"])[:3],
                "near_m": self.NEAR_M, "source": self.source}
