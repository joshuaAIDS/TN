import math


def _m_per_deg(lat):
    return 111320.0, 111320.0 * math.cos(math.radians(lat))
