import os

import numpy as np
import shapely

from .load_fc import _read_fc
from .search_box import _search_box
from .to_metres import _to_metres


class MappedZones:
    """Distance from the plot boundary to railways, aerodromes, quarries and defence land in data/osm_zones.geojson."""
    FILE = "osm_zones.geojson"
    # check: (feature kinds it reads, "near" distance in m, farthest distance reported in m)
    CHECKS = {
        "railway": (("rail", "railway_land"), 30, 500),       # Railways: building within 30 m of railway land needs an NOC
        "aerodrome": (("aerodrome",), 20000, 30000),          # AAI height clearance (NOCAS) applies around aerodromes
        "quarry": (("quarry",), 500, 2000),                   # blasting, dust and heavy vehicles; not a legal limit
        "defence": (("military",), 100, 1000),                # MoD: building next to defence land can need an NOC
    }
    MIN_SHARE = 0.02          # an outline covering less of the plot than this is a boundary mismatch, not an overlap
    LIST_N = 3

    def __init__(self, data_dir):
        geoms, props, meta = _read_fc(os.path.join(data_dir, self.FILE))
        self.source, self.date = meta.get("source", ""), meta.get("date", "")
        self.groups, self.trees = {}, {}
        for name, (kinds, _near, _look) in self.CHECKS.items():
            idx = [i for i, p in enumerate(props) if p.get("kind") in kinds]
            if idx:
                gs = np.array([geoms[i] for i in idx], dtype=object)
                self.groups[name] = (gs, [props[i] for i in idx])
                self.trees[name] = shapely.STRtree(gs)

    def stats(self):
        if not self.trees:
            return "not loaded (run tools/build_osm_from_pbf.py)"
        return ", ".join(f"{name} {len(self.groups[name][1]):,}" for name in self.CHECKS if name in self.groups)

    def check(self, g, name):
        kinds, near_m, look_m = self.CHECKS[name]
        if not self.trees:
            return {"status": "not_loaded", "note": "OpenStreetMap zone data is not loaded on this server "
                                                    "(tools/build_osm_from_pbf.py)."}
        base = {"near_m": near_m, "look_m": look_m, "source": self.source, "dataset_date": self.date,
                "approximate": True}
        tree = self.trees.get(name)
        idx = tree.query(_search_box(g, look_m)) if tree is not None else np.array([], dtype=int)
        if not idx.size:
            return {"status": "clear", "inside": [], "near": [], "nearest": None, **base}
        gs, ps = self.groups[name]
        c = g.centroid
        plot = _to_metres(g, c.y, c.x)
        feats = _to_metres(gs[idx], c.y, c.x)
        dist = shapely.distance(plot, feats)
        plot_m2 = plot.area or 1.0
        inside, others = [], []
        for k in np.argsort(dist):
            if dist[k] > look_m:
                break
            f, p = feats[k], ps[int(idx[k])]
            item = {"name": p.get("name", ""), "kind": p.get("label") or p.get("kind", ""), "osm": p.get("osm", "")}
            hit = self._overlap(plot, f, plot_m2)
            if hit:
                inside.append({**item, **hit})
            else:
                others.append({**item, "distance_m": round(float(dist[k]))})
        near = [x for x in others if x["distance_m"] <= near_m]
        status = "inside" if inside else "near" if near else "clear"
        return {"status": status, "inside": inside[:self.LIST_N], "near": near[:self.LIST_N],
                "nearest": others[0] if others else None, **base}

    def _overlap(self, plot, f, plot_m2):
        """How a feature lies on the plot: {"overlap_m2", "pct"} for an outline, {"length_m"} for a line crossing it."""
        if not plot.intersects(f):
            return None
        if f.geom_type in ("Polygon", "MultiPolygon"):
            m2 = plot.intersection(f).area
            return {"overlap_m2": round(m2), "pct": round(100 * m2 / plot_m2, 1)} if m2 / plot_m2 >= self.MIN_SHARE else None
        length = plot.intersection(f).length
        return {"length_m": round(length)} if length >= 1 else None
