import math


def _m_per_deg_geodetic(lat):
    """Metres per degree of latitude and of longitude on the WGS84 ellipsoid."""
    p = math.radians(lat)
    north = 111132.92 - 559.82 * math.cos(2 * p) + 1.175 * math.cos(4 * p) - 0.0023 * math.cos(6 * p)
    east = 111412.84 * math.cos(p) - 93.5 * math.cos(3 * p) + 0.118 * math.cos(5 * p)
    return north, east
