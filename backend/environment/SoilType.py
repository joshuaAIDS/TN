import math
import os
import threading

import numpy as np

# What each SoilGrids WRB group means for someone buying or building, in Tamil Nadu terms.
# risk: "high" needs a soil test and a foundation designed for it; "medium" check before building; "low" usual.
GROUPS = {
    "Vertisols": ("Black cotton soil", "கரிசல் மண்", "high",
                  "Clay that swells when wet and shrinks when dry. It cracks walls, floors and compound walls unless "
                  "the foundation goes below the zone that moves (deeper footings or under-reamed piles)."),
    "Fluvisols": ("Alluvial soil (river deposits)", "வண்டல் மண்", "medium",
                  "Soft, layered river deposits, often with water close to the surface. Check the bearing capacity "
                  "and the flood history before building."),
    "Gleysols": ("Waterlogged soil", "", "high",
                 "Soil that stays wet for long periods: poor drainage and a high water table. Needs a raised plinth, "
                 "drainage and damp-proofing."),
    "Solonchaks": ("Saline soil", "உவர் மண்", "high",
                   "Salty soil that attacks concrete and steel. Use sulphate-resisting cement and protect the "
                   "reinforcement."),
    "Solonetz": ("Sodic (alkaline) soil", "களர் மண்", "high",
                 "Alkaline soil that turns sticky when wet and hard when dry, with poor drainage. Needs a soil test."),
    "Arenosols": ("Sandy soil", "மணல்", "low",
                  "Drains well. Loose sand settles under load, so the ground is compacted before building."),
    "Leptosols": ("Shallow soil over rock", "", "low",
                  "Rock close to the surface: a strong base for a house, but digging, borewells and septic tanks cost "
                  "more."),
    "Cambisols": ("Young brown soil", "", "low", "Moderately developed soil; usually good for building."),
    "Luvisols": ("Red soil", "செம்மண்", "low", "Red soil with clay-rich subsoil; usually firm and good for building."),
    "Lixisols": ("Red soil", "செம்மண்", "low", "Red soil with clay-rich subsoil; usually firm and good for building."),
    "Acrisols": ("Red / lateritic soil", "செம்மண்", "low",
                 "Weathered, acidic red soil; usually firm. Acidic soil can need protected foundations."),
    "Alisols": ("Red / lateritic soil", "செம்மண்", "low", "Weathered, acidic red soil; usually firm."),
    "Ferralsols": ("Lateritic soil", "", "low", "Deeply weathered, firm soil; good for building."),
    "Nitisols": ("Deep red soil", "செம்மண்", "low", "Deep, well-drained red soil; good for building."),
    "Plinthosols": ("Lateritic soil (hardens in air)", "", "medium",
                    "Iron-rich soil that hardens when exposed and can hold water above it. Check drainage."),
    "Planosols": ("Soil with a dense clay layer", "", "medium",
                  "A dense clay layer holds water above it after rain. Check drainage."),
    "Stagnosols": ("Seasonally wet soil", "", "medium", "Water stands above a dense layer after rain. Check drainage."),
    "Histosols": ("Peat (organic soil)", "", "high", "Very soft organic soil; not fit for normal foundations."),
}
DEFAULT_GROUP = ("Soil", "", "low", "")
HIGH_CLAY_PCT = 40          # USDA "clay" class: swelling and poor drainage are likely even outside Vertisols
SEARCH_CELLS = 8            # about 2 km: built-up cells have no estimate, so the nearest estimated cell is used
DEPTH = "30–60 cm"


def texture_class(clay: float, sand: float, silt: float) -> str:
    """USDA soil texture class from percentages."""
    if silt + 1.5 * clay < 15:
        return "Sand"
    if silt + 1.5 * clay < 30:
        return "Loamy sand"
    if (7 <= clay < 20 and sand > 52 and silt + 2 * clay >= 30) or (clay < 7 and silt < 50 and silt + 2 * clay >= 30):
        return "Sandy loam"
    if 7 <= clay < 27 and 28 <= silt < 50 and sand <= 52:
        return "Loam"
    if (silt >= 50 and 12 <= clay < 27) or (50 <= silt < 80 and clay < 12):
        return "Silt loam"
    if silt >= 80 and clay < 12:
        return "Silt"
    if 20 <= clay < 35 and silt < 28 and sand > 45:
        return "Sandy clay loam"
    if 27 <= clay < 40 and 20 < sand <= 45:
        return "Clay loam"
    if 27 <= clay < 40 and sand <= 20:
        return "Silty clay loam"
    if clay >= 35 and sand > 45:
        return "Sandy clay"
    if clay >= 40 and silt >= 40:
        return "Silty clay"
    return "Clay"


class SoilType:
    """Soil group and texture at a plot from data/soil/soil_<state>.npz (tools/build_soil.py)."""
    PATH = ("soil", "soil_tn.npz")

    def __init__(self, data_dir, state=None):
        self.state = (state or "TN").upper()
        soil_dir = os.path.join(data_dir, "soil")
        candidates = []
        if state:
            candidates.append(os.path.join(soil_dir, f"soil_{state.lower()}.npz"))
        candidates.append(os.path.join(data_dir, *self.PATH))
        if os.path.isdir(soil_dir):
            for fn in sorted(os.listdir(soil_dir)):
                if fn.startswith("soil_") and fn.endswith(".npz"):
                    candidates.append(os.path.join(soil_dir, fn))
        self.path = next((p for p in candidates if os.path.exists(p)), candidates[0])
        self._d, self._lock = None, threading.Lock()   # loaded on the first check (~25 MB)

    def _data(self):
        if self._d is None and os.path.exists(self.path):
            with self._lock:
                if self._d is None:
                    with np.load(self.path) as z:
                        self._d = {"clay": z["clay"], "sand": z["sand"], "wrb": z["wrb"],
                                   "tf": tuple(float(x) for x in z["transform"]),
                                   "names": [str(x) for x in z["wrb_names"]], "source": str(z["source"])}
        return self._d

    def stats(self):
        return "ready" if os.path.exists(self.path) else "not loaded (run tools/build_soil.py)"

    def _cell(self, d, lat, lon):
        """(row, col, metres away) of the nearest cell with an estimate, or None"""
        x0, y0, dx, dy = d["tf"]
        r, c = math.floor((y0 - lat) / dy), math.floor((lon - x0) / dx)   # floor: just outside the grid is not cell 0
        h, w = d["wrb"].shape
        if not (0 <= r < h and 0 <= c < w):
            return None
        if d["wrb"][r, c] >= 0:
            return r, c, 0
        r0, r1, c0, c1 = max(r - SEARCH_CELLS, 0), min(r + SEARCH_CELLS + 1, h), max(c - SEARCH_CELLS, 0), min(c + SEARCH_CELLS + 1, w)
        rr, cc = np.nonzero(d["wrb"][r0:r1, c0:c1] >= 0)
        if not len(rr):
            return None
        m_lat = 111_320.0
        m_lon = m_lat * np.cos(np.radians(lat))
        dist = np.hypot((rr + r0 - r) * dy * m_lat, (cc + c0 - c) * dx * m_lon)
        k = int(np.argmin(dist))
        return int(rr[k] + r0), int(cc[k] + c0), int(round(float(dist[k]), -1))

    def check(self, lat, lon):
        d = self._data()
        if d is None:
            return {"status": "not_loaded", "note": "Soil data is not loaded on this server (tools/build_soil.py)."}
        hit = self._cell(d, lat, lon)
        if hit is None:
            return {"status": "no_data", "source": d["source"],
                    "note": "SoilGrids has no estimate for this spot (usually a built-up area or the coast)."}
        r, c, away = hit
        clay, sand = float(d["clay"][r, c]) / 10.0, float(d["sand"][r, c]) / 10.0
        silt = max(0.0, 100.0 - clay - sand)
        group = d["names"][int(d["wrb"][r, c])]
        common, tamil, risk, note = GROUPS.get(group, DEFAULT_GROUP)
        texture = texture_class(clay, sand, silt)
        if risk == "low" and clay >= HIGH_CLAY_PCT:
            risk = "medium"
            note = (note + " " if note else "") + f"The subsoil is about {clay:.0f}% clay, so swelling and slow drainage are possible."
        return {"status": "ok", "group": group, "common": common, "tamil": tamil if self.state == "TN" else "",
                "risk": risk, "note": note,
                "texture": texture, "clay_pct": round(clay, 1), "sand_pct": round(sand, 1), "silt_pct": round(silt, 1),
                "depth": DEPTH, "distance_m": away, "source": d["source"]}
