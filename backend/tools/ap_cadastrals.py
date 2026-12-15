"""Normalize APSAC_AP_Cadastrals.parquet into PlotChoice's standard parcel schema.

APSAC columns: d_name, m_name, v_name, dmv_code, parcel_num, descriptio, geometry
Output columns: lgd_district_code, lgd_taluk_code, lgd_village_code,
                district_code, taluk_code, village_code,
                survey_number, sub_division, is_fmb, geometry
"""
import collections
import csv
import difflib
import json
import os
import re
import time

import pyarrow as pa
import pyarrow.parquet as pq

AP_DISTRICT_LGD = {
    "anantapur": "502",
    "ananthapur": "502",
    "chittoor": "503",
    "kadapa": "504",
    "ysr": "504",
    "ysrkadapa": "504",
    "eastgodavari": "505",
    "guntur": "506",
    "krishna": "510",
    "kurnool": "511",
    "nellore": "515",
    "spsrnellore": "515",
    "prakasam": "517",
    "prakasham": "517",
    "srikakulam": "519",
    "visakhapatnam": "520",
    "visakapatnam": "520",
    "vizianagaram": "521",
    "westgodavari": "523",
}

_CLEAN_RE = re.compile(r"\[#[^\]]*\]|\(\s*(?:rural|urban|r|u|bit|part)\s*\)", re.I)
_HO_RE = re.compile(r"\bh\s*/\s*o\b.*$", re.I)
_DASH_SUBDIV = re.compile(r"^(\d+[A-Z]?)-([A-Z0-9]{1,4})$", re.I)
_BIG_RANGE = re.compile(r"^\d+-\d{3,}$")

# Historical / APSAC spellings keyed by (lgd_district_code, _norm(mandal_name)) -> target _norm(lgd_mandal)
AP_MANDAL_ALIASES = {
    ("503", "vayalpad"): "valmikipuram",
    ("503", "vayalpadu"): "valmikipuram",
    ("504", "cuddapah"): "kadapa",
    ("505", "kakinada"): "kakinadarural",
    ("505", "kakinadaurban"): "kakinadarural",
    ("505", "rajahmundry"): "rajahmundryrural",
    ("505", "rajahmundryurban"): "rajahmundryrural",
    ("505", "rajamahendravaram"): "rajahmundryrural",
    ("505", "rajamahendravaramrural"): "rajahmundryrural",
    ("505", "gangavaramk"): "kgangavaram",
    ("520", "gangarajumadugula"): "gmadugula",
}


def _norm(s: str | None) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def _phonetic(s: str | None) -> str:
    s = _norm(s)
    for a, b in (("ph", "p"), ("bh", "b"), ("dh", "d"), ("th", "t"), ("sh", "s"), ("ch", "c"),
                 ("kh", "k"), ("gh", "g"), ("ee", "i"), ("oo", "u"), ("aa", "a"), ("ou", "u"), ("au", "u")):
        s = s.replace(a, b)
    s = re.sub(r"[aeiouh]", "", s)
    return re.sub(r"(.)\1+", r"\1", s)


def _clean_name(s: str | None) -> str:
    t = _CLEAN_RE.sub("", s or "")
    return re.sub(r"\s+", " ", t).strip()


def split_parcel_num(p: str | None) -> tuple[str, str]:
    s = re.sub(r"\s+", "", str(p or ""))
    if not s:
        return "", ""
    if "/" in s:
        a, b = s.split("/", 1)
        return a, b
    if "-" in s and not _BIG_RANGE.match(s):
        m = _DASH_SUBDIV.match(s)
        if m:
            return m.group(1), m.group(2)
    return s, ""


class APMatcher:
    """Resolve (d_name, m_name, v_name, dmv_code) to LGD codes with fallback to AP<dmv_code>."""

    def __init__(self, lgd_csv: str):
        self.mandals: dict[str, dict[str, str]] = collections.defaultdict(dict)
        self.mandals_ph: dict[str, dict[str, str]] = collections.defaultdict(dict)
        self.villages: dict[tuple[str, str], dict[str, str]] = collections.defaultdict(dict)
        self.villages_ph: dict[tuple[str, str], dict[str, str]] = collections.defaultdict(dict)
        self.dist_villages: dict[str, dict[str, tuple[str, str]]] = collections.defaultdict(dict)
        self.overrides: dict[str, str] = {}
        self._cache: dict[tuple[str, str, str, str], tuple[str, str, str]] = {}

        with open(lgd_csv, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r["State Name(In English)"].strip().upper() != "ANDHRA PRADESH":
                    continue
                dc = r["District code"].strip()
                tc = r["Subdistrict code"].strip()
                vc = r["Village code"].strip()
                mname = r["Subdistrict Name(In English)"].strip()
                vname = r["Village Name(In English)"].strip()
                mn, mp = _norm(mname), _phonetic(mname)
                vn, vp = _norm(vname), _phonetic(vname)
                if mn:
                    self.mandals[dc].setdefault(mn, tc)
                    base_mn = _norm(_HO_RE.sub("", _clean_name(mname)))
                    if base_mn:
                        self.mandals[dc].setdefault(base_mn, tc)
                if mp:
                    self.mandals_ph[dc].setdefault(mp, tc)
                if vn:
                    self.villages[(dc, tc)].setdefault(vn, vc)
                    self.dist_villages[dc].setdefault(vn, (tc, vc))
                if vp:
                    self.villages_ph[(dc, tc)].setdefault(vp, vc)

    def _find_mandal(self, dc: str, m_name: str) -> str:
        mn = _norm(m_name)
        if not mn:
            return ""
        mmap = self.mandals.get(dc, {})
        alias = AP_MANDAL_ALIASES.get((dc, mn))
        if alias and alias in mmap:
            return mmap[alias]
        if mn in mmap:
            return mmap[mn]
        base = _norm(_HO_RE.sub("", m_name or ""))
        if base in mmap:
            return mmap[base]
        mp = _phonetic(m_name)
        if mp in self.mandals_ph.get(dc, {}):
            return self.mandals_ph[dc][mp]
        hit = difflib.get_close_matches(mn, mmap.keys(), n=1, cutoff=0.82)
        return mmap[hit[0]] if hit else ""

    def _find_village(self, dc: str, tc: str, v_name: str) -> tuple[str, str]:
        cleaned = _clean_name(v_name)
        vn = _norm(cleaned)
        if not vn:
            return tc, ""
        if tc:
            vmap = self.villages.get((dc, tc), {})
            if vn in vmap:
                return tc, vmap[vn]
            vp = _phonetic(cleaned)
            if vp in self.villages_ph.get((dc, tc), {}):
                return tc, self.villages_ph[(dc, tc)][vp]
            hit = difflib.get_close_matches(vn, vmap.keys(), n=1, cutoff=0.86)
            if hit:
                return tc, vmap[hit[0]]
        dv = self.dist_villages.get(dc, {})
        if vn in dv:
            return dv[vn]
        return tc, ""

    def resolve(self, d_name: str, m_name: str, v_name: str, dmv_code: str) -> tuple[str, str, str]:
        key = (d_name or "", m_name or "", v_name or "", dmv_code or "")
        if key in self._cache:
            return self._cache[key]
        dc = AP_DISTRICT_LGD.get(_norm(d_name), "")
        if not dc:
            self._cache[key] = ("", "", "")
            return ("", "", "")
        tc = self._find_mandal(dc, _clean_name(m_name))
        tc, vc = self._find_village(dc, tc, v_name or "")
        if not tc:
            dmv = re.sub(r"[^0-9A-Za-z]", "", dmv_code or "")
            tc = f"AP{dc}M{dmv[:4] or _norm(m_name)[:8]}"
        if not vc:
            dmv = re.sub(r"[^0-9A-Za-z]", "", dmv_code or "")
            vc = f"AP{dmv}" if dmv else f"AP{dc}_{_norm(v_name)[:12]}"
            self.overrides[vc] = _clean_name(v_name) or _clean_name(m_name) or vc
        out = (dc, tc, vc)
        self._cache[key] = out
        return out


SCHEMA = pa.schema([
    ("lgd_district_code", pa.string()),
    ("lgd_taluk_code", pa.string()),
    ("lgd_village_code", pa.string()),
    ("district_code", pa.string()),
    ("taluk_code", pa.string()),
    ("village_code", pa.string()),
    ("survey_number", pa.string()),
    ("sub_division", pa.string()),
    ("is_fmb", pa.string()),
    ("geometry", pa.binary()),
])


def prepare_ap_parquet(raw_parquet: str, lgd_csv: str, out_parquet: str, override_json: str, force: bool = False) -> str:
    """Stream APSAC_AP_Cadastrals.parquet into PlotChoice's normalized parquet schema."""
    if not force and os.path.isfile(out_parquet) and os.path.getsize(out_parquet) > 0:
        if os.path.getmtime(out_parquet) >= os.path.getmtime(raw_parquet) and os.path.isfile(override_json):
            return out_parquet

    t0 = time.time()
    print(f"Normalizing {os.path.basename(raw_parquet)} for PlotChoice (streaming row groups)…", flush=True)
    matcher = APMatcher(lgd_csv)
    pf = pq.ParquetFile(raw_parquet)
    tmp = out_parquet + ".part"
    os.makedirs(os.path.dirname(out_parquet), exist_ok=True)
    os.makedirs(os.path.dirname(override_json), exist_ok=True)

    cols = ["d_name", "m_name", "v_name", "dmv_code", "parcel_num", "descriptio", "geometry"]
    kept, skipped = 0, 0
    with pq.ParquetWriter(tmp, SCHEMA, compression="snappy") as writer:
        for rg in range(pf.num_row_groups):
            tbl = pf.read_row_group(rg, columns=cols)
            d_col = tbl.column("d_name").to_pylist()
            m_col = tbl.column("m_name").to_pylist()
            v_col = tbl.column("v_name").to_pylist()
            dmv_col = tbl.column("dmv_code").to_pylist()
            p_col = tbl.column("parcel_num").to_pylist()
            desc_col = tbl.column("descriptio").to_pylist()
            g_col = tbl.column("geometry").to_pylist()

            out_cols: dict[str, list] = {f.name: [] for f in SCHEMA}
            for d, m, v, dmv, pnum, desc, geom in zip(d_col, m_col, v_col, dmv_col, p_col, desc_col, g_col):
                if not d or not geom:
                    skipped += 1
                    continue
                ld, lt, lv = matcher.resolve(d, m, v, dmv)
                if not ld:
                    skipped += 1
                    continue
                dmv_s = str(dmv or "").strip()
                dc, tc, vc = (dmv_s[:2], dmv_s[2:4], dmv_s[4:]) if len(dmv_s) >= 7 else ("", "", "")
                sv, sd = split_parcel_num(pnum)
                out_cols["lgd_district_code"].append(ld)
                out_cols["lgd_taluk_code"].append(lt)
                out_cols["lgd_village_code"].append(lv)
                out_cols["district_code"].append(dc)
                out_cols["taluk_code"].append(tc)
                out_cols["village_code"].append(vc)
                out_cols["survey_number"].append(sv)
                out_cols["sub_division"].append(sd or None)
                out_cols["is_fmb"].append("1" if desc == "Parcel Boundary" else "0")
                out_cols["geometry"].append(geom)
                kept += 1

            if out_cols["lgd_district_code"]:
                writer.write_table(pa.table(out_cols, schema=SCHEMA))

    os.replace(tmp, out_parquet)
    existing = json.load(open(override_json, encoding="utf-8")) if os.path.isfile(override_json) else {}
    existing.update(matcher.overrides)
    json.dump(existing, open(override_json, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"Normalized {kept:,} AP parcels ({skipped:,} skipped, {len(matcher.overrides):,} village fallbacks) "
          f"in {time.time() - t0:.1f} s -> {os.path.basename(out_parquet)}", flush=True)
    return out_parquet
