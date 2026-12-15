import os

import shapely

from .load_fc import _read_fc
from .to_metres import _to_metres


class FloodHazard:
    """Chennai flood hazard zones from data/flood/chennai_flood_hazard.geojson (tools/build_flood_hazard.py)."""
    # The map covers the Chennai area only, so a plot outside every mapped zone is "not_mapped", never clear.
    PATH = ("flood", "chennai_flood_hazard.geojson")
    ORDER = ("high", "moderate", "low")          # worst first: the plot's status is the worst zone it overlaps
    MIN_SHARE = 0.02                             # less of the plot than this is a boundary mismatch, not an overlap

    def __init__(self, data_dir):
        geoms, props, meta = _read_fc(os.path.join(data_dir, *self.PATH))
        keep = [(g, p["zone"]) for g, p in zip(geoms, props) if p.get("zone") in self.ORDER]
        self.geoms = [g for g, _ in keep]
        self.zones = [z for _, z in keep]
        self.tree = shapely.STRtree(self.geoms) if self.geoms else None
        self.meta = {k: meta.get(k, "") for k in ("source", "licence", "url", "dataset_date", "fetched_at")}

    def stats(self):
        if not self.tree:
            return "not loaded (run tools/build_flood_hazard.py)"
        return ", ".join(f"{z} {self.zones.count(z):,}" for z in self.ORDER) + " zone pieces"

    def check(self, g):
        if not self.tree:
            return {"status": "not_loaded", "note": "Flood hazard data is not loaded on this server "
                                                    "(tools/build_flood_hazard.py)."}
        c = g.centroid
        plot = _to_metres(g, c.y, c.x)
        plot_m2 = plot.area or 1.0
        area, pieces = dict.fromkeys(self.ORDER, 0.0), []
        for j in self.tree.query(g, predicate="intersects"):
            part = plot.intersection(_to_metres(self.geoms[j], c.y, c.x))
            area[self.zones[j]] += part.area
            pieces.append(part)
        zones = [{"zone": z, "overlap_m2": round(area[z]), "pct": round(100 * area[z] / plot_m2, 1)}
                 for z in self.ORDER if area[z] / plot_m2 >= self.MIN_SHARE]
        mapped = shapely.union_all(pieces).area / plot_m2 if pieces else 0.0
        return {"status": zones[0]["zone"] if zones else "not_mapped", "zone": zones[0]["zone"] if zones else None,
                "zones": zones, "mapped_pct": round(min(100.0, 100 * mapped), 1), **self.meta}
