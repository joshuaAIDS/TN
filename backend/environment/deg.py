import shapely

from .m_per_deg import _m_per_deg


def _deg(m, lat):
    """Metres -> degrees, averaging the latitude and longitude scales (good enough for 50 m to 5 km)."""
    a, b = _m_per_deg(lat)
    return m / ((a + b) / 2)


def _deg_box(g, m, lat):
    """The plot's bounding box grown by m metres on every side: the index query window for a radius."""
    r = _deg(m, lat)
    w, s, e, n = g.bounds
    return shapely.box(w - r, s - r, e + r, n + r)
