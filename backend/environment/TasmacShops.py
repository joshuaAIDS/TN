import json, math, os

import numpy as np
import shapely

from .constants import COMPASS, TASMAC_WHY
from .m_per_deg_geodetic import _m_per_deg_geodetic


class TasmacShops:
    """Straight-line distance from the plot boundary to TASMAC shops in data/tasmac_shops.json (tools/build_tasmac.py)."""
    RADII_M = (500, 1000, 2000, 5000)   # counts of operating shops within these distances
    LIST_N = 5                          # operating shops listed, nearest first
    LOOK_M = 50000                      # nothing farther than this is reported
    UNCERTAIN_M = 2000                  # a shop with a location warning inside this distance is flagged as uncertain
    ROUND_M = 10                        # distances are rounded to this many metres: the positions are not that exact
    MAP_LIMIT = 3000                    # most shops sent for the map layer in one request
    # A list built without the TASMAC Ledger (--no-mirror) has no trading flags. Every shop not marked closed then
    # counts as operating, so a plot is never told that nothing is near.
    status_known = True

    def __init__(self, data_dir):
        self.path = os.path.join(data_dir, "tasmac_shops.json")
        self.shops, self.meta, self.unlocated = [], {}, {}
        if os.path.exists(self.path):
            with open(self.path, encoding="utf-8") as f:
                d = json.load(f)
            self.meta = d.get("meta", {})
            self.status_known = bool(self.meta.get("sources", {}).get("mirror"))
            for s in d.get("shops", []):
                if s.get("lat") is not None and s.get("lon") is not None:
                    self.shops.append(s)
                elif self._is_operating(s):
                    self.unlocated[s.get("district", "")] = self.unlocated.get(s.get("district", ""), 0) + 1
        self.lat = np.array([s["lat"] for s in self.shops], dtype=float)
        self.lon = np.array([s["lon"] for s in self.shops], dtype=float)
        self.operating = np.array([self._is_operating(s) for s in self.shops], dtype=bool)

    def _is_operating(self, s):
        return s.get("status") == "trading" if self.status_known else s.get("status") not in ("closed", "not_trading")

    @property
    def source(self):
        src = self.meta.get("sources", {})
        text = "TASMAC consumer portal shop locator (tasmac.tn.gov.in), fetched " + (src.get("official_fetched_at") or "")[:10]
        return text + (", trading status from TASMAC Ledger (Reclaim Chennai)" if src.get("mirror") else "")

    def stats(self):
        if not self.shops:
            return "not loaded (run tools/build_tasmac.py)"
        return f"{len(self.shops):,} shops ({int(self.operating.sum()):,} trading)" if self.status_known else \
            f"{len(self.shops):,} shops (trading status not available: all not marked closed count as operating)"

    def _round(self, m):
        return int(round(m / self.ROUND_M) * self.ROUND_M)

    def _item(self, i, dist_m, x, y):
        s = self.shops[i]
        on_plot = dist_m < 1
        bearing = (math.degrees(math.atan2(x, y)) + 360) % 360
        return {"no": s["no"], "distance_m": self._round(dist_m), "on_plot": on_plot,
                "direction": "" if on_plot else COMPASS[int(((bearing + 22.5) % 360) // 45)],
                "address": s["address"], "taluk": s["taluk"], "district": s["district"], "status": s["status"],
                "conf": s["conf"], "mall": s["mall"], "lat": s["lat"], "lon": s["lon"],
                # warnings are only worth showing when the position itself is in doubt
                "warn": [TASMAC_WHY.get(w, w) for w in s["why"]] if s["conf"] != "ok" else []}

    @staticmethod
    def _link(poly, x, y, lat0, lon0, kx, ky):
        """[lon, lat] pairs of the line from the closest point of the plot boundary to a shop."""
        line = shapely.shortest_line(poly, shapely.Point(x, y))
        (ax, ay), (bx, by) = line.coords[0], line.coords[-1]
        return [[round(lon0 + ax / kx, 6), round(lat0 + ay / ky, 6)], [round(lon0 + bx / kx, 6), round(lat0 + by / ky, 6)]]

    def check(self, g, district=""):
        if not self.shops:
            return {"status": "not_loaded", "note": "TASMAC shop data is not loaded on this server (tools/build_tasmac.py)."}
        c = g.centroid
        lat0, lon0 = c.y, c.x
        ky, kx = _m_per_deg_geodetic(lat0)
        x, y = (self.lon - lon0) * kx, (self.lat - lat0) * ky
        cand = np.flatnonzero(np.hypot(x, y) <= self.LOOK_M + 5000)     # a survey plot is never wider than a few km
        poly = shapely.transform(g, lambda a: np.column_stack([(a[:, 0] - lon0) * kx, (a[:, 1] - lat0) * ky]))
        d = shapely.distance(poly, shapely.points(x[cand], y[cand])) if cand.size else np.array([])
        keep = d <= self.LOOK_M
        cand, d = cand[keep], d[keep]
        order = np.argsort(d)
        op, other, nearest_i = [], [], None
        for k in order:
            i = int(cand[k])
            item = self._item(i, float(d[k]), float(x[i]), float(y[i]))
            if self.operating[i]:
                nearest_i = i if nearest_i is None else nearest_i
                op.append(item)
            else:
                other.append(item)
        if op and not op[0]["on_plot"]:
            op[0]["link"] = self._link(poly, float(x[nearest_i]), float(y[nearest_i]), lat0, lon0, kx, ky)
        d_op = d[self.operating[cand]]
        within = {str(r): int((d_op <= r).sum()) for r in self.RADII_M}
        uncertain = sum(1 for it in op if it["distance_m"] <= self.UNCERTAIN_M and it["conf"] != "ok")
        return {
            "status": "ok" if op else "none_near",
            "nearest": op[0] if op else None,
            "nearby": op[:self.LIST_N],
            "within": within,
            "uncertain": uncertain, "uncertain_m": self.UNCERTAIN_M,
            "other": {"within_1000": sum(1 for it in other if it["distance_m"] <= 1000), "nearest": other[0] if other else None},
            "unlocated_trading_in_district": self.unlocated.get(district, 0),
            "look_m": self.LOOK_M, "round_m": self.ROUND_M, "source": self.source, "built_at": self.meta.get("built_at", ""),
            "note": ("Straight-line distance from the plot boundary to the shop's mapped point, rounded to "
                     f"{self.ROUND_M} m. The positions are as published by TASMAC and are not surveyed; the road distance is longer."
                     + ("" if self.status_known else " Trading status was not available when this list was built, so every shop "
                        "not marked closed is counted as operating.")),
        }

    def in_bbox(self, bbox):
        """Shops inside west,south,east,north as GeoJSON points for the map layer."""
        w, s, e, n = bbox
        idx = np.flatnonzero((self.lon >= w) & (self.lon <= e) & (self.lat >= s) & (self.lat <= n))
        feats = [{"type": "Feature", "properties": {"no": self.shops[i]["no"],
                                                    "status": "trading" if self.operating[i] else self.shops[i]["status"],
                                                    "conf": self.shops[i]["conf"], "taluk": self.shops[i]["taluk"]},
                  "geometry": {"type": "Point", "coordinates": [self.shops[i]["lon"], self.shops[i]["lat"]]}}
                 for i in idx[:self.MAP_LIMIT]]
        return {"type": "FeatureCollection", "features": feats, "truncated": len(idx) > self.MAP_LIMIT}
