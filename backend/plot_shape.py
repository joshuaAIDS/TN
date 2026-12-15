"""Shape, size and facing of a plot from its map outline (for the Vastu / plot shape check).

The outline's minimum rotated rectangle gives the length, width and the four sides. Each side faces the compass
direction of its outward normal. The parts of the boundary that no neighbouring survey touches are "open": a road,
a water body or a village edge. When exactly one side is mostly open it is reported as the likely front (road side);
otherwise the person picks it.
"""
import math

import numpy as np
import shapely

from environment import COMPASS, _to_metres

SHORT = ("N", "NE", "E", "SE", "S", "SW", "W", "NW")
SNAP_M = 1.0              # a neighbour within this distance of the boundary counts as touching it
SIMPLIFY_M = 0.75         # wiggles smaller than this are not corners
OPEN_MIN_M = 3.0          # an open stretch shorter than this is a drawing gap, not a road frontage
OPEN_SHARE = 0.5          # a side is "open" when at least half of it touches no survey


def compass8(bearing: float) -> str:
    return SHORT[int(((bearing % 360) + 22.5) // 45) % 8]


def _largest(g):
    return max(shapely.get_parts(g), key=lambda x: x.area) if g.geom_type == "MultiPolygon" else g


def _label(rect_share: float, aspect: float, corners: int) -> str:
    if corners == 3:
        return "Triangular"
    if rect_share >= 0.95:
        return "Square" if aspect <= 1.15 else "Rectangle"
    if rect_share >= 0.8:
        return "Nearly rectangular"
    return "Irregular"


def _open_by_side(plot_m, others_m, normals: np.ndarray) -> np.ndarray:
    """metres of plot boundary with no neighbour, credited to the rectangle side whose normal is closest"""
    ring = plot_m.exterior
    if others_m:
        ring = ring.difference(shapely.union_all([o.boundary for o in others_m]).buffer(SNAP_M))
    out = np.zeros(4)
    for part in shapely.get_parts(ring):
        xy = shapely.get_coordinates(part)
        if len(xy) < 2:
            continue
        a, b = xy[:-1], xy[1:]
        mid = (a + b) / 2
        bearing = np.degrees(np.arctan2(mid[:, 0], mid[:, 1]))          # from the plot centre (the origin)
        diff = np.abs((bearing[:, None] - normals[None, :] + 180) % 360 - 180)
        np.add.at(out, np.argmin(diff, axis=1), np.hypot(*(b - a).T))
    return out


def shape_of(g, others=()) -> dict:
    """{label, length_m, width_m, aspect, rect_share, corners, tilt_deg, sides: [...], likely_front} for a lon/lat
    polygon `g`; `others` = the geometries of the surveys around it (any village)."""
    g = _largest(g)
    c = g.centroid
    plot_m = _to_metres(g, c.y, c.x)
    others_m = [o for o in (_to_metres(o, c.y, c.x) for o in others) if o.distance(plot_m) <= SNAP_M]
    rect = shapely.minimum_rotated_rectangle(plot_m)
    if rect.geom_type != "Polygon" or rect.area <= 0:
        return {"status": "no_shape"}
    corners_xy = np.asarray(rect.exterior.coords)[:4]
    rc = corners_xy.mean(axis=0)
    sides = []
    for k in range(4):
        a, b = corners_xy[k], corners_xy[(k + 1) % 4]
        mid = (a + b) / 2 - rc
        sides.append({"bearing": math.degrees(math.atan2(mid[0], mid[1])) % 360, "length_m": float(np.hypot(*(b - a)))})
    normals = np.array([s["bearing"] for s in sides])
    open_m = _open_by_side(plot_m.buffer(0), others_m, normals)
    for s, o in zip(sides, open_m):
        s["open_m"] = round(float(min(o, s["length_m"])), 1)
        s["faces"] = compass8(s["bearing"])
        s["faces_name"] = COMPASS[SHORT.index(s["faces"])]
        s["bearing"] = round(s["bearing"], 1)
        s["length_m"] = round(s["length_m"], 1)
    sides.sort(key=lambda s: s["bearing"])                              # north-most first, clockwise
    lengths = sorted(s["length_m"] for s in sides)
    width, length = lengths[0], lengths[-1]
    tilt = min(abs(((s["bearing"] + 45) % 90) - 45) for s in sides)
    simple = plot_m.simplify(SIMPLIFY_M, preserve_topology=True)
    corners = max(len(simple.exterior.coords) - 1, 3) if simple.geom_type == "Polygon" else 0
    rect_share = plot_m.area / rect.area
    aspect = length / width if width else math.inf
    open_sides = [s["faces"] for s in sides if s["open_m"] >= OPEN_MIN_M and s["open_m"] >= OPEN_SHARE * s["length_m"]]
    return {
        "status": "ok",
        "label": _label(rect_share, aspect, corners),
        "length_m": length, "width_m": width,
        "aspect": round(aspect, 2) if math.isfinite(aspect) else None,
        "rect_share": round(rect_share, 2),
        "corners": corners,
        "tilt_deg": round(tilt, 1),
        "sides": sides,
        "open_sides": open_sides,
        "likely_front": open_sides[0] if len(open_sides) == 1 else None,
    }
