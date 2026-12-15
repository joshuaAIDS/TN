"""Location checks for a plot, computed on the map server.

Data files are optional; a check reports "not_loaded" when its file is missing:
  data/water_bodies.geojson  polygons (lakes, tanks/eri, ponds/kulam, reservoirs) and lines
                             (rivers, canals, channels). Built by tools/build_water.py from
                             OpenStreetMap, or from the TNGIS water bodies layer if you get it.
  data/groundwater.json      CGWB / India-WRIS observation wells with depth to water.
                             Built by tools/build_groundwater.py from the CGWB CSV or PDF.
  data/osm_zones.geojson     railway lines and land, aerodromes, quarries, defence land (OpenStreetMap).
                             Built by tools/build_osm_from_pbf.py.
  data/flood/                Chennai flood hazard zones. Built by tools/build_flood_hazard.py.
  data/soil/soil_tn.npz      SoilGrids soil group and texture (250 m). Built by tools/build_soil.py.
"""
from .constants import COMPASS, LOOK_M, NEAR_M, TASMAC_WHY, WELL_KM
from .m_per_deg import _m_per_deg
from .deg import _deg, _deg_box
from .load_fc import _load_fc, _read_fc
from .corridor_m import _corridor_m
from .m_per_deg_geodetic import _m_per_deg_geodetic
from .to_metres import _to_metres
from .search_box import _search_box
from .WaterBodies import WaterBodies
from .Groundwater import Groundwater
from .BurialGrounds import BurialGrounds
from .PowerLines import PowerLines
from .Nearby import Nearby
from .TasmacShops import TasmacShops
from .MappedZones import MappedZones
from .FloodHazard import FloodHazard
from .SoilType import SoilType

__all__ = [
    "NEAR_M", "LOOK_M", "WELL_KM", "COMPASS", "TASMAC_WHY",
    "_m_per_deg", "_deg", "_deg_box", "_load_fc", "_read_fc", "_corridor_m", "_m_per_deg_geodetic", "_to_metres", "_search_box",
    "WaterBodies", "Groundwater", "BurialGrounds", "PowerLines", "Nearby", "TasmacShops", "MappedZones", "FloodHazard", "SoilType",
]
