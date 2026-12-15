"""Adjoining surveys grouped by the side of the plot they lie on, as a sale deed states the four boundaries."""
import math

import numpy as np
import shapely

SIDES = ("north", "east", "south", "west")


def _side_weights(shared, cx: float, cy: float, kx: float) -> np.ndarray:
    """Length of shared boundary on each side, measured at segment midpoints (x scaled by kx to metres-like units)."""
    xy = shapely.get_coordinates(shared)
    if not len(xy):
        return np.zeros(4)
    parts = shapely.get_parts(shared)
    counts = shapely.get_num_coordinates(parts)
    ends = np.cumsum(counts)
    a = np.delete(xy, ends - 1, axis=0)           # segment starts: every vertex except the last of each part
    b = np.delete(xy, ends - counts, axis=0)      # segment ends: every vertex except the first of each part
    if not len(a):                                # corner contact only: the shared points decide
        a = b = xy
    mid = (a + b) / 2
    bearing = np.degrees(np.arctan2((mid[:, 0] - cx) * kx, mid[:, 1] - cy))
    side = (((bearing + 45) % 360) // 90).astype(int)
    length = np.hypot((b[:, 0] - a[:, 0]) * kx, b[:, 1] - a[:, 1])
    return np.bincount(side, weights=length + 1e-12, minlength=4)


def by_side(plot, named: list[tuple[str, object]]) -> dict[str, list[str]]:
    """{'north': ['112'], 'east': [], ...} for (survey number, geometry) pairs that touch the plot.

    Each survey is listed once, on the side holding most of its shared boundary; a survey split into
    several polygons is summed across them.
    """
    out = {s: [] for s in SIDES}
    if not named:
        return out
    c = plot.centroid
    kx = math.cos(math.radians(c.y))
    shared = shapely.intersection(plot.boundary, shapely.boundary([g for _, g in named]))
    weight: dict[str, np.ndarray] = {}
    for (name, _), part in zip(named, shared):
        weight[name] = weight.get(name, 0) + _side_weights(part, c.x, c.y, kx)
    for name in sorted(weight, key=lambda s: (len(s), s)):
        out[SIDES[int(np.argmax(weight[name]))]].append(name)
    return out
