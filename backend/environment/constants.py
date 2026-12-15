NEAR_M = 50          # "next to a water body" – the usual buffer for tanks / channels
LOOK_M = 500         # report the nearest water body within this distance
WELL_KM = 15         # nearest wells within this radius

COMPASS = ("north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west")

# Plain-language meaning of the location warnings tools/build_tasmac.py can attach to a shop
TASMAC_WHY = {
    "far_from_its_taluk": "it is mapped far from the taluk TASMAC lists it in",
    "outside_its_taluk": "it is mapped outside the taluk TASMAC lists it in",
    "coarse_precision": "its published position is rounded coarsely",
    "mirror_fix_only": "its position comes only from a secondary copy of the TASMAC data",
    "mirror_differs": "TASMAC's list and the secondary copy give different positions",
    "not_in_district_list": "it is missing from TASMAC's own district list",
    "no_fix": "no position is published for it",
    "taluk_label_differs": "the taluk name differs from the map, though the address matches the position",
}
