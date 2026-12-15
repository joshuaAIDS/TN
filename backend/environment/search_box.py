import shapely

from .m_per_deg_geodetic import _m_per_deg_geodetic


def _search_box(g, m):
    """The plot's bounding box grown by m metres on every side, in lon/lat: the index query window for a radius."""
    w, s, e, n = g.bounds
    ky, kx = _m_per_deg_geodetic((s + n) / 2)
    return shapely.box(w - m / kx, s - m / ky, e + m / kx, n + m / ky)
