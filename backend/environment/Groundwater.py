import json, os

import numpy as np

from .constants import WELL_KM


class Groundwater:
    def __init__(self, data_dir):
        self.path = os.path.join(data_dir, "groundwater.json")
        self.wells, self.source = [], ""
        if os.path.exists(self.path):
            with open(self.path, encoding="utf-8") as f:
                d = json.load(f)
            self.wells = d.get("wells", [])
            self.source = d.get("source", "CGWB observation wells")
        self.lat = np.array([w["lat"] for w in self.wells]) if self.wells else None
        self.lon = np.array([w["lon"] for w in self.wells]) if self.wells else None

    def stats(self):
        return f"{len(self.wells):,} wells" if self.wells else "not loaded (run tools/build_groundwater.py)"

    def check(self, lat, lon):
        if not self.wells:
            return {"status": "not_loaded", "note": "Groundwater data is not loaded on this server (tools/build_groundwater.py)."}
        r = 6371.0
        p1, p2 = np.radians(lat), np.radians(self.lat)
        dl = np.radians(self.lon - lon)
        km = 2 * r * np.arcsin(np.sqrt(np.sin((p2 - p1) / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2))
        idx = [int(i) for i in np.argsort(km)[:3] if km[i] <= WELL_KM]
        if not idx:
            return {"status": "none_near", "note": f"No observation well within {WELL_KM} km.", "source": self.source}
        wells = []
        for i in idx:
            w = self.wells[i]
            wells.append({"name": w.get("name", ""), "type": w.get("type", ""), "distance_km": round(float(km[i]), 1),
                          "depth_m": w.get("depth_m"), "date": w.get("date", ""),
                          "change_m": w.get("change_m"), "change_note": w.get("change_note", "")})
        depths = [w["depth_m"] for w in wells if isinstance(w["depth_m"], (int, float))]
        avg = round(sum(depths) / len(depths), 1) if depths else None
        band = None if avg is None else "shallow" if avg < 5 else "moderate" if avg < 15 else "deep" if avg < 30 else "very deep"
        return {"status": "ok", "wells": wells, "avg_depth_m": avg, "band": band, "source": self.source}
