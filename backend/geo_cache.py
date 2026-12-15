"""Fast reloading of map data that is slow to prepare: shapes as WKB and values as JSON, in data/_cache.

A cache file is a Parquet table written the first time it is needed and read on every later start. It is
rebuilt when any source file changes (size or modification time) or when CACHE_VERSION or the caller's key
changes, so it never needs a separate build step. If the cache cannot be written (read-only disk), the data
is simply prepared again each time.

Columns: shapes ("g:" + name, WKB) and JSON values ("j:" + name). Either may hold None.

Measured on the statewide data (Nov 2026): water bodies 11.4 s from GeoJSON vs about 1 s from this cache;
road corridors 8 s vs under 0.5 s.
"""
import json
import os

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import shapely

CACHE_VERSION = 1
CACHE_DIR = "_cache"
KEY = b"plotchoice_cache_key"


def enabled() -> bool:
    return os.environ.get("GEO_CACHE", "on").strip().lower() not in ("off", "0", "false", "no")


def _stamp(paths) -> str:
    parts = []
    for p in paths:
        try:
            st = os.stat(p)
            parts.append(f"{os.path.basename(p)}:{st.st_size}:{st.st_mtime_ns}")
        except OSError:
            parts.append(f"{os.path.basename(p)}:missing")
    return ";".join(parts)


def cache_file(data_dir: str, name: str) -> str:
    return os.path.join(data_dir, CACHE_DIR, f"{name}.parquet")


def _write(path: str, cols: dict, key: str) -> None:
    arrays, names = [], []
    for name, values in cols.items():
        if name.startswith("g:"):
            arr = np.asarray(values, dtype=object)
            wkb = shapely.to_wkb(arr) if len(arr) else []
            arrays.append(pa.array(list(wkb), type=pa.binary()))
        elif name.startswith("j:"):
            arrays.append(pa.array([None if v is None else json.dumps(v, ensure_ascii=False, separators=(",", ":"))
                                    for v in values], type=pa.string()))
        else:
            raise ValueError(f"cache column {name!r} must start with g: or j:")
        names.append(name)
    table = pa.Table.from_arrays(arrays, names=names).replace_schema_metadata({KEY: key.encode()})
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    pq.write_table(table, tmp, compression="zstd")
    os.replace(tmp, path)                                # never leave a half-written cache behind


def _read(path: str, key: str, raw: bool = False) -> dict | None:
    try:
        meta = pq.read_schema(path).metadata or {}
    except (OSError, pa.ArrowException):
        return None
    if meta.get(KEY) != key.encode():
        return None
    table = pq.read_table(path)
    out, col = {}, None
    for name in table.column_names:
        col = table.column(name)
        if raw:
            out[name] = col.to_pylist()
        elif name.startswith("g:"):
            out[name] = shapely.from_wkb(np.asarray(col.to_pylist(), dtype=object))
        else:
            out[name] = [None if v is None else json.loads(v) for v in col.to_pylist()]
    del table, col
    release_arrow_memory()
    return out


def release_arrow_memory() -> None:
    """Give the memory Arrow reserved while reading back to the system. Arrow keeps it otherwise: about 300 MB
    after reading the water layer, ~270 MB per district of plots."""
    pa.default_memory_pool().release_unused()


def load(data_dir: str, name: str, sources: list[str], build, key: str = "", raw: bool = False) -> dict:
    """The columns build() returns, from the cache when it is current, else built now and cached.

    build() returns {"g:shapes": [...], "j:props": [...], ...}; all columns have the same length.
    raw: return the stored WKB bytes and JSON text without decoding them (after a fresh build too), for data
    that is decoded a few rows at a time.
    """
    full_key = f"v{CACHE_VERSION}|{key}|{_stamp(sources)}"
    path = cache_file(data_dir, name)
    if enabled():
        cached = _read(path, full_key, raw)
        if cached is not None:
            return cached
    cols = build()
    if enabled():
        try:
            _write(path, cols, full_key)
            if raw:
                return _read(path, full_key, raw)
        except (OSError, pa.ArrowException) as e:
            print(f"[cache] could not write {path}: {e}", flush=True)
    return _encode_raw(cols) if raw else cols


def _encode_raw(cols: dict) -> dict:
    """build() output in the raw form (WKB bytes, JSON text), when the cache could not be written."""
    out = {}
    for name, values in cols.items():
        if name.startswith("g:"):
            out[name] = [None if v is None else shapely.to_wkb(v) for v in values]
        else:
            out[name] = [None if v is None else json.dumps(v, ensure_ascii=False) for v in values]
    return out
