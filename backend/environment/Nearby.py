import os

import shapely

from .deg import _deg, _deg_box
from .load_fc import _load_fc


class Nearby:
    """Nearest schools, hospitals, transport and other places from data/amenities.geojson, as straight-line distances."""
    # category: (label, search radius km, how many to list)
    CATS = {
        "school": ("School", 5, 5), "college": ("College / university", 15, 5), "hospital": ("Hospital", 15, 5),
        "clinic": ("Clinic", 5, 5), "bus_stand": ("Bus stand", 15, 3), "railway": ("Railway station", 30, 3),
        "metro": ("Metro station", 15, 3), "airport": ("Airport", 150, 2), "junction": ("NH intersection", 40, 2),
        "it_park": ("IT park", 40, 3), "rail_line": ("Railway line", 5, 1), "metro_line": ("Metro line", 5, 1),
        "industrial": ("Industrial area", 2, 3), "landfill": ("Landfill / dump yard", 3, 2),
    }
    WARN_M = {"landfill": 1000, "industrial": 500}         # nuisance warnings within these distances

    def __init__(self, data_dir):
        geoms, props, _tree, self.source = _load_fc(os.path.join(data_dir, "amenities.geojson"))
        self.by = {}
        for g, p in zip(geoms, props):
            gs, ps = self.by.setdefault(p.get("cat"), ([], []))
            gs.append(g)
            ps.append(p)
        self.trees = {c: shapely.STRtree(gs) for c, (gs, _) in self.by.items() if gs}

    def stats(self):
        if not self.trees:
            return "not loaded (run tools/build_osm_layers.py nearby)"
        return ", ".join(f"{c} {len(self.by[c][0])}" for c in sorted(self.by))

    def check(self, g):
        if not self.trees:
            return {"status": "not_loaded", "note": "Nearby places are not loaded on this server (tools/build_osm_layers.py nearby)."}
        lat = g.centroid.y
        one_m = _deg(1, lat)
        out, warnings = {}, []
        for cat, (label, km, n) in self.CATS.items():
            tree = self.trees.get(cat)
            if tree is None:
                continue
            gs, ps = self.by[cat]
            hits = []
            for j in tree.query(_deg_box(g, km * 1000, lat)):
                d = g.distance(gs[j]) / one_m
                if d <= km * 1000:                       # the index window is a square; keep the real radius only
                    hits.append((d, j))
            hits.sort()
            items = [{"name": ps[j].get("name") or "", "km": round(d / 1000, 2), "inside": d < 1} for d, j in hits[:n]]
            if items:
                out[cat] = {"label": label, "items": items}
            if cat in self.WARN_M and hits and hits[0][0] <= self.WARN_M[cat]:
                d, j = hits[0]
                warnings.append({"cat": cat, "label": label, "name": ps[j].get("name") or "", "m": round(d),
                                 "inside": d < 1})
        return {"status": "ok", "places": out, "warnings": warnings, "source": self.source,
                "note": "Straight-line distance; OpenStreetMap can miss small or new places."}
