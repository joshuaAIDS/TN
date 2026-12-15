"""Build data/soil/soil_tn.npz (soil type and texture for Tamil Nadu) for PlotChoice.

  python tools/build_soil.py            # downloads four ISRIC SoilGrids layers (about a minute, ~10 MB)

Source: ISRIC SoilGrids 2.0 (https://soilgrids.org), CC BY 4.0, 250 m grid, through ISRIC's public map service
(maps.isric.org, no key). The per-point REST API is not used at run time: it takes 10-90 s per point and is often
paused. Layers kept:
  wrb            most probable WRB soil group (Vertisols = black cotton soil, ...)
  clay/sand/silt 30-60 cm depth, g/kg (the depth closest to a house foundation that SoilGrids models)
Cells the source leaves empty (sea, large built-up areas) are 0 in every layer.
"""
import argparse
import io
import os
import ssl
import sys
import time
import urllib.request

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import states as S  # noqa: E402

OUT = os.path.join(HERE, "data", "soil", "soil_tn.npz")
TN_BOX = S.STATES["TN"]["bbox"]                 # lon/lat, the same box as the groundwater wells
WCS = ("https://maps.isric.org/mapserv?map=/map/{map}.map&SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage"
       "&COVERAGEID={cov}&FORMAT=image/tiff&SUBSET=long({x0},{x1})&SUBSET=lat({y0},{y1})"
       "&SUBSETTINGCRS=http://www.opengis.net/def/crs/EPSG/0/4326"
       "&OUTPUTCRS=http://www.opengis.net/def/crs/EPSG/0/4326")
LAYERS = {"wrb": ("wrb", "MostProbable"), "clay": ("clay", "clay_30-60cm_mean"),
          "sand": ("sand", "sand_30-60cm_mean"), "silt": ("silt", "silt_30-60cm_mean")}
# SoilGrids 2.0 WRB legend: the 30 reference soil groups in alphabetical order (Vertisols = 29)
WRB = ["Acrisols", "Albeluvisols", "Alisols", "Andosols", "Arenosols", "Calcisols", "Cambisols", "Chernozems",
       "Cryosols", "Durisols", "Ferralsols", "Fluvisols", "Gleysols", "Gypsisols", "Histosols", "Kastanozems",
       "Leptosols", "Lixisols", "Luvisols", "Nitisols", "Phaeozems", "Planosols", "Plinthosols", "Podzols",
       "Regosols", "Solonchaks", "Solonetz", "Stagnosols", "Umbrisols", "Vertisols"]
SOURCE = "ISRIC SoilGrids 2.0 (CC BY 4.0), 250 m grid"


def fetch(layer: str, tries: int = 3, bbox=TN_BOX) -> tuple[np.ndarray, tuple[float, float, float, float]]:
    """(array, (x0, y0, dx, dy)) of one layer over bbox; x0/y0 = the top-left corner."""
    m, cov = LAYERS[layer]
    url = WCS.format(map=m, cov=cov, x0=bbox[0], x1=bbox[2], y0=bbox[1], y1=bbox[3])
    for n in range(1, tries + 1):
        try:
            with urllib.request.urlopen(url, timeout=300, context=ssl.create_default_context()) as r:
                body = r.read()
            if not body.startswith((b"II*\x00", b"MM\x00*")):
                raise ValueError(f"not a GeoTIFF: {body[:200]!r}")
            im = Image.open(io.BytesIO(body))
            sx, sy, _ = im.tag_v2[33550]
            x0, y0 = im.tag_v2[33922][3:5]
            return np.array(im), (float(x0), float(y0), float(sx), float(sy))
        except (OSError, ValueError, KeyError) as e:
            print(f"  {layer}: attempt {n} failed: {e}", flush=True)
            if n == tries:
                raise
            time.sleep(5 * n)


def resample(a: np.ndarray, src, dst, shape) -> np.ndarray:
    """nearest-neighbour copy of grid `a` (transform src) onto the grid dst/shape"""
    x0, y0, dx, dy = dst
    cols = ((x0 + (np.arange(shape[1]) + 0.5) * dx - src[0]) / src[2]).astype(int)
    rows = ((src[1] - (y0 - (np.arange(shape[0]) + 0.5) * dy)) / src[3]).astype(int)
    cols = np.clip(cols, 0, a.shape[1] - 1)
    rows = np.clip(rows, 0, a.shape[0] - 1)
    return a[np.ix_(rows, cols)]


def build(bbox=TN_BOX) -> dict:
    got = {}
    for name in LAYERS:
        t0 = time.time()
        got[name] = fetch(name, bbox=bbox)
        print(f"  {name}: {got[name][0].shape[1]}x{got[name][0].shape[0]} cells in {time.time() - t0:.0f} s", flush=True)
    clay, tf = got["clay"]
    shape = clay.shape
    layers = {k: (v if t == tf and v.shape == shape else resample(v, t, tf, shape)) for k, (v, t) in got.items()}
    texture = (layers["clay"] > 0) & (layers["sand"] > 0)
    # 0 is both "Acrisols" and "no data" in the WRB layer: keep it as a soil group only where texture exists
    wrb = layers["wrb"].astype(np.int16)
    wrb[~texture] = -1
    return {"clay": layers["clay"].astype(np.uint16), "sand": layers["sand"].astype(np.uint16),
            "silt": layers["silt"].astype(np.uint16), "wrb": wrb.astype(np.int8),
            "transform": np.array(tf, dtype=np.float64), "wrb_names": np.array(WRB), "source": np.array(SOURCE)}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    S.add_state_args(ap)
    a = ap.parse_args()
    state = S.resolve_state(a.state)
    cfg = S.state_config(state)
    data_dir = S.resolve_data_dir(HERE, state, a.data_dir)
    bbox = cfg["bbox"]
    out_path = os.path.join(data_dir, "soil", cfg["soil_file"])

    print(f"Downloading SoilGrids layers for {cfg['name']} {bbox} ...", flush=True)
    d = build(bbox=bbox)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    tmp = out_path + ".part.npz"
    np.savez_compressed(tmp, **d)
    os.replace(tmp, out_path)
    filled = float((d["wrb"] >= 0).mean())
    print(f"Wrote {os.path.relpath(out_path, HERE)} ({os.path.getsize(out_path) / 1e6:.1f} MB, {filled:.0%} of cells have soil data)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
