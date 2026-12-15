import os

from .corridor_m import _corridor_m
from .deg import _deg, _deg_box
from .load_fc import read_fc_lazy

TOWER_TOLERANCE_M = 5


def _by_kv_then_distance(x):
    return -x["kv"], x["distance_m"]


class PowerLines:
    """HT power lines and towers from data/power_lines.geojson."""
    LOOK_M = 100

    def __init__(self, data_dir):
        # shapes kept as WKB and decoded per candidate, like the water bodies (154 MB as shapes)
        self.geoms, self.props, self.tree, meta = read_fc_lazy(os.path.join(data_dir, "power_lines.geojson"))
        self.source = meta.get("source", "")

    def stats(self):
        n = sum(1 for p in self.props if p.get("kind") != "tower")
        return f"{n:,} power lines" if self.tree else "not loaded (run tools/build_osm_layers.py)"

    def check(self, g):
        if not self.tree:
            return {"status": "not_loaded", "note": "Power line data is not loaded on this server (tools/build_osm_layers.py)."}
        lat = g.centroid.y
        one_m = _deg(1, lat)
        tower_zone = None
        crosses, corridor, near, towers = [], [], [], 0
        for j in self.tree.query(_deg_box(g, self.LOOK_M, lat)):
            ln, pr = self.geoms[j], self.props[j]
            if pr.get("kind") == "tower":
                if tower_zone is None:
                    tower_zone = g.buffer(TOWER_TOLERANCE_M * one_m)
                if tower_zone.contains(ln):
                    towers += 1
                continue
            kv, kind = int(pr.get("kv") or 0), pr.get("kind", "line")
            half = _corridor_m(kind, kv)
            d = round(g.distance(ln) / one_m, 1)
            item = {"kind": kind, "kv": kv, "name": pr.get("name", ""), "distance_m": d, "corridor_m": half}
            if g.intersects(ln):
                crosses.append({**item, "length_m": round(g.intersection(ln).length / one_m)})
            elif d <= half:
                corridor.append(item)
            elif d <= self.LOOK_M:
                near.append(item)
        status = "crosses" if crosses or towers else "corridor" if corridor else "near" if near else "clear"
        return {"status": status, "crosses": sorted(crosses, key=_by_kv_then_distance)[:3],
                "corridor": sorted(corridor, key=_by_kv_then_distance)[:3],
                "near": sorted(near, key=lambda x: x["distance_m"])[:3], "towers_on_plot": towers,
                "look_m": self.LOOK_M, "source": self.source}
