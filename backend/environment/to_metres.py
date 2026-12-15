import numpy as np
import shapely

from .m_per_deg_geodetic import _m_per_deg_geodetic


def _to_metres(geoms, lat0, lon0):
    """Lon/lat geometries -> metres east and north of (lon0, lat0); under 1 % error within a few tens of km."""
    ky, kx = _m_per_deg_geodetic(lat0)
    return shapely.transform(geoms, lambda a: np.column_stack([(a[:, 0] - lon0) * kx, (a[:, 1] - lat0) * ky]))
