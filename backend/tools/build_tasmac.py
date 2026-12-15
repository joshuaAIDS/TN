"""Build data/tasmac_shops.json: every TASMAC retail shop with a checked map location.

  python tools/build_tasmac.py                 # download (polite, resumable) and build
  python tools/build_tasmac.py --refresh       # download everything again
  python tools/build_tasmac.py --offline       # rebuild from the files already in downloads/tasmac/
  python tools/build_tasmac.py --no-mirror     # skip the Reclaim Chennai ledger (then no shop has a trading flag)
  python tools/build_tasmac.py --harvest-only  # download only, do not build

Sources (see docs/tasmac_findings.md for the evidence, the accuracy numbers and, first of all, TASMAC's terms of use)
  1. TASMAC consumer portal API. The shop locator on tasmac.tn.gov.in is a front end over a public JSON API (no login, no key, no captcha). One request per district:
       POST https://shopdashboard-api.tasmace2e.in/api/rv-shop/get-districtList
       POST https://dashboard-api.tasmace2e.in/api/rv-shop/get-shopListBy-DistrictId   {"i_DistrictId": n}
     It gives shop number, address, taluk, mall flag, latitude and longitude for every shop.
  2. TASMAC Ledger by Reclaim Chennai (tasmac.reclaimchennai.city/shops), an independent copy of the same feed. It is used for the trading / not trading / closed flag and to add the few shops the district lists leave out. Its coordinates are the TASMAC feed's own (checked: identical for every shop that has a fix in both), so they are not counted as independent confirmation. Built with --no-mirror, the list has no trading flags at all, and the map server then counts every shop not marked closed as operating.

Be polite: one request every 2 seconds, three tries per request, everything is cached under downloads/tasmac/.
"""
import argparse, json, math, os, re, statistics, sys, time, urllib.error, urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone
from difflib import SequenceMatcher

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.path.join(ROOT, "data")
DL = os.path.join(ROOT, "downloads", "tasmac")
OUT = os.path.join(DATA, "tasmac_shops.json")

API_LIST = "https://shopdashboard-api.tasmace2e.in/api/rv-shop/"
API_DISTRICT = "https://dashboard-api.tasmace2e.in/api/rv-shop/get-shopListBy-DistrictId"
MIRROR_URL = "https://tasmac.reclaimchennai.city/shops"
UA = "PlotChoice-land-report/1.0 (TASMAC shop data build, one request every 2 seconds)"
DELAY_S = 2.0

TN_BBOX = (8.0, 13.7, 76.1, 80.5)       # south, north, west, east: Tamil Nadu with a margin
AGREE_M = 250                           # two sources closer than this are treated as the same place
TALUK_OUTLIER_KM = 25                   # a shop this far from the middle of its own taluk's shops is suspect
TALUK_EDGE_M = 3000                     # cadastral check: a shop may sit this far outside the taluk it names (border, naming)
ADDRESS_NEAR_M = 4000                   # a village named in the address within this distance confirms the location
STATUS = {"trading": "trading", "stopped": "not_trading", "not trading": "not_trading", "closed": "closed"}


def now_iso():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def hav_m(lat1, lon1, lat2, lon2):
    """Great-circle distance in metres."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * 6371008.8 * math.asin(math.sqrt(a))



def _call(url, payload=None, post=False, retries=3):
    """One polite HTTP call with retries. payload -> JSON body; post=True with no payload sends an empty body."""
    body = None
    headers = {"User-Agent": UA, "Accept": "application/json, text/html;q=0.8"}
    if post or payload is not None:
        body = json.dumps(payload).encode() if payload is not None else b""
        headers["Content-Type"] = "application/json"
    last = None
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, data=body, headers=headers)
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            last = e
            if e.code < 500 and e.code != 429:      # a client error will not get better by retrying
                raise
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            last = e
        if attempt < retries:
            time.sleep(DELAY_S * 2 ** attempt)
    raise RuntimeError(f"{url} failed after {retries} tries: {last}")


def _cached(name, refresh, offline, fetch):
    """Return (payload, fetched_at). Reads downloads/tasmac/<name> when present, else calls fetch()."""
    path = os.path.join(DL, name)
    if os.path.exists(path) and not refresh:
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        return d["payload"], d["fetched_at"]
    if offline:
        raise SystemExit(f"--offline: {name} is not in {DL}. Run once without --offline.")
    os.makedirs(DL, exist_ok=True)
    payload = fetch()
    time.sleep(DELAY_S)
    fetched_at = now_iso()
    with open(path + ".part", "w", encoding="utf-8") as f:
        json.dump({"fetched_at": fetched_at, "payload": payload}, f, ensure_ascii=False)
    os.replace(path + ".part", path)
    return payload, fetched_at


def _data(resp, what):
    if not isinstance(resp, dict) or resp.get("status") is not True or not isinstance(resp.get("data"), list):
        raise RuntimeError(f"{what}: unexpected answer from TASMAC: {str(resp)[:200]}")
    return resp["data"]


def harvest_official(refresh, offline):
    districts, d_at = _cached("official_districts.json", refresh, offline,
                              lambda: json.loads(_call(API_LIST + "get-districtList", post=True)))
    districts = _data(districts, "district list")
    register, r_at = _cached("official_shop_register.json", refresh, offline,
                             lambda: json.loads(_call(API_LIST + "get-shopList", post=True)))
    register = _data(register, "shop register")
    shops, fetched = [], [d_at, r_at]
    for d in districts:
        did = d["revenue_district_id"]
        print(f"  district {did:>2} {d['revenue_district_name']} ...", end=" ", flush=True)
        resp, at = _cached(f"official_district_{did}.json", refresh, offline,
                           lambda did=did: json.loads(_call(API_DISTRICT, {"i_DistrictId": did})))
        rows = _data(resp, f"district {did}")
        for r in rows:
            r["_district_name"] = d["revenue_district_name"]
        shops += rows
        fetched.append(at)
        print(f"{len(rows)} shops")
    return districts, register, shops, min(fetched)


def parse_mirror(html):
    """The shops page of the Reclaim Chennai ledger carries every shop as JSON in its Next.js payload."""
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', html, flags=re.S)
    stream = "".join(json.loads('"' + c + '"') for c in chunks)
    i = stream.find('"rows":[')
    if i < 0:
        raise RuntimeError("the Reclaim Chennai shops page no longer carries a rows list; update parse_mirror()")
    rows, _ = json.JSONDecoder().raw_decode(stream[i + len('"rows":'):])
    return rows


def harvest_mirror(refresh, offline):
    return _cached("mirror_rows.json", refresh, offline,
                   lambda: parse_mirror(_call(MIRROR_URL).decode("utf-8", errors="replace")))



def valid_fix(lat, lon):
    return (lat is not None and lon is not None and math.isfinite(lat) and math.isfinite(lon)
            and not (abs(lat) < 1e-6 and abs(lon) < 1e-6)
            and TN_BBOX[0] <= lat <= TN_BBOX[1] and TN_BBOX[2] <= lon <= TN_BBOX[3])


def _num(v):
    try:
        return float(str(v).strip())
    except (TypeError, ValueError):
        return None


def _clean(s):
    return re.sub(r"\s+", " ", (s or "").replace("&amp;", "&")).strip(" ,.")


def _name_key(s):
    """Same loose spelling key the EC village lookup uses: Vilathuppatty ~ Vilathuppatti, Illuppur ~ Iluppur."""
    s = re.sub(r"\(.*?\)", " ", (s or "").lower())
    s = re.sub(r"[^a-z]", "", s).replace("y", "i")
    return re.sub(r"(.)\1+", r"\1", s)


def merge(official, mirror_rows):
    """One record per shop number. Location from the TASMAC feed; trading flag and extra shops from the mirror."""
    mirror = {int(r["shop_no"]): r for r in (mirror_rows or []) if r.get("shop_no") is not None}
    shops, seen = [], set()
    for r in official:
        no = int(r["RVShopsNo"])
        if no in seen:
            continue
        seen.add(no)
        lat, lon = _num(r.get("latitude")), _num(r.get("longitude"))
        m = mirror.get(no) or {}
        why = []
        if valid_fix(lat, lon):
            src = "official"
            m_lat, m_lon = _num(m.get("lat")), _num(m.get("lon"))
            if valid_fix(m_lat, m_lon) and hav_m(lat, lon, m_lat, m_lon) > AGREE_M:
                why.append("mirror_differs")        # never seen so far: the mirror re-publishes the same coordinates
        elif valid_fix(_num(m.get("lat")), _num(m.get("lon"))):
            src, lat, lon = "mirror", _num(m.get("lat")), _num(m.get("lon"))
            why.append("mirror_fix_only")
        else:
            src, lat, lon = "none", None, None
            why.append("no_fix")
        shops.append({
            "no": no, "district": r.get("_district_name") or "", "taluk": _clean(r.get("talukaName")),
            "address": _clean(r.get("Address")), "lat": lat, "lon": lon,
            "status": STATUS.get(str(m.get("trading_status", "")).lower(), "unknown"),
            "mall": bool(r.get("isMallShop")), "src": src, "why": why, "taluk_check": "n/a", "address_check": "n/a",
        })
    for no, m in mirror.items():                    # shops the district lists leave out
        if no in seen:
            continue
        lat, lon = _num(m.get("lat")), _num(m.get("lon"))
        ok = valid_fix(lat, lon)
        shops.append({
            "no": no, "district": m.get("district") or "", "taluk": _clean(m.get("taluk")),
            "address": _clean(m.get("address")), "lat": lat if ok else None, "lon": lon if ok else None,
            "status": STATUS.get(str(m.get("trading_status", "")).lower(), "unknown"), "mall": False,
            "src": "mirror" if ok else "none", "why": ["not_in_district_list"] + ([] if ok else ["no_fix"]),
            "taluk_check": "n/a", "address_check": "n/a",
        })
    return shops


def spatial_checks(shops):
    """Checks that need no outside data: far from its own taluk, coordinates with a coarse resolution."""
    groups = defaultdict(list)
    for s in shops:
        if s["lat"] is not None:
            groups[(s["district"], s["taluk"])].append(s)
    for g in groups.values():
        if len(g) < 5:
            continue
        mlat = statistics.median(s["lat"] for s in g)
        mlon = statistics.median(s["lon"] for s in g)
        for s in g:
            if hav_m(s["lat"], s["lon"], mlat, mlon) / 1000 > TALUK_OUTLIER_KM:
                s["why"].append("far_from_its_taluk")
    for s in shops:
        if s["lat"] is not None and len(str(s["lat"]).split(".")[-1]) <= 3 and len(str(s["lon"]).split(".")[-1]) <= 3:
            s["why"].append("coarse_precision")


def _read_json(path):
    raw = open(path, "rb").read()
    try:
        return json.loads(raw.decode("utf-8"))
    except UnicodeDecodeError:                       # data files built on Windows may be cp1252
        return json.loads(raw.decode("cp1252"))


def cadastral_check(shops):
    """For districts that have cadastral data (data/parcels.parquet): is the shop within TALUK_EDGE_M of the taluk its own record names? A taluk-level check: it catches wrong-place errors, not errors of a few hundred metres."""
    need = [os.path.join(DATA, n) for n in ("parcels.parquet", "villages.geojson", "names.json")]
    if not all(os.path.exists(p) for p in need):
        return None
    try:
        import pyarrow.parquet as pq  # type: ignore[import-not-found]
        import shapely  # type: ignore[import-not-found]
        from shapely.geometry import Point, shape  # type: ignore[import-not-found]
    except ImportError:
        return None
    names, villages = _read_json(need[2]), _read_json(need[1])["features"]
    t = pq.read_table(need[0], columns=["lgd_village_code", "lgd_taluk_code", "lgd_district_code"])
    village_taluk = {}
    for v, tk, d in zip(*(t.column(c).to_pylist() for c in ("lgd_village_code", "lgd_taluk_code", "lgd_district_code"))):
        village_taluk.setdefault(v, (tk, d))
    by_taluk, named = defaultdict(list), []
    for f in villages:
        try:
            g = shapely.make_valid(shape(f["geometry"]))
        except shapely.errors.ShapelyError:
            g = shape(f["geometry"]).buffer(0)
        key = _name_key((f["properties"].get("name") or "").split(" · ")[0])    # Chennai names read "Perambur · village 148"
        if len(key) >= 5:
            named.append((key, g))
        tk = village_taluk.get(f["properties"]["code"])
        if tk:
            by_taluk[tk].append(g)
    taluk_geom = {k: shapely.union_all(v) for k, v in by_taluk.items()}
    district_taluks = defaultdict(list)             # LGD district name key -> [(taluk name key, geometry)]
    for (tk, d), g in taluk_geom.items():
        district_taluks[_name_key(names["district"].get(d, ""))].append((_name_key(names["taluk"].get(tk, "")), g))
    stats = Counter()
    for s in shops:
        if s["lat"] is None:
            continue
        cands = district_taluks.get(_name_key(s["district"]))
        if not cands:
            continue
        pt = Point(s["lon"], s["lat"])
        want = _name_key(s["taluk"])
        best = max(cands, key=lambda c: SequenceMatcher(None, want, c[0]).ratio())
        if SequenceMatcher(None, want, best[0]).ratio() < 0.8 and not (want and (want in best[0] or best[0] in want)):
            stats[(s["district"], "taluk name not matched")] += 1
        else:
            d_m = best[1].distance(pt) * 111000                      # degrees to metres, enough for a 3 km test
            if d_m <= TALUK_EDGE_M:
                s["taluk_check"] = "ok"
                stats[(s["district"], "taluk: inside or within 3 km of the taluk it names")] += 1
            else:
                s["taluk_check"] = "mismatch"
                s["why"].append("outside_its_taluk")
                stats[(s["district"], "taluk: more than 3 km outside the taluk it names")] += 1
        # Address check, positive evidence only: a village named in the address lies near the mapped point. A miss proves
        # nothing (many villages share a name, and city addresses name wards and streets), so it never lowers confidence.
        akey = _name_key(s["address"])
        mentioned = [g for k, g in named if k in akey] if akey else []
        if mentioned and min(g.distance(pt) for g in mentioned) * 111000 <= ADDRESS_NEAR_M:
            s["address_check"] = "confirmed"
            stats[(s["district"], "address: a village named in it is within 4 km of the point")] += 1
        else:
            stats[(s["district"], "address: not confirmed (no village named, or none close)")] += 1
        if s.get("address_check") == "confirmed" and {"far_from_its_taluk", "outside_its_taluk"} & set(s["why"]):
            s["why"] = [w for w in s["why"] if w not in ("far_from_its_taluk", "outside_its_taluk")] + ["taluk_label_differs"]
    return {f"{d}: {k}": v for (d, k), v in sorted(stats.items())}


def classify(shops):
    for s in shops:
        if s["src"] == "none":
            s["conf"] = "none"
        else:
            hard = {"far_from_its_taluk", "outside_its_taluk", "coarse_precision", "mirror_fix_only", "not_in_district_list",
                    "mirror_differs"}
            s["conf"] = "check" if hard & set(s["why"]) else "ok"


def build(official, mirror_rows):
    shops = merge(official, mirror_rows)
    spatial_checks(shops)
    cadastral = cadastral_check(shops)
    classify(shops)
    return shops, cadastral


def write_output(shops, cadastral, official_at, mirror_at, n_districts, n_register, no_mirror):
    counts = Counter()
    for s in shops:
        counts["conf_" + s["conf"]] += 1
        counts["status_" + s["status"]] += 1
        for w in s["why"]:
            counts["why_" + w] += 1
    meta = {
        "built_at": now_iso(),
        "sources": {
            "official": "TASMAC consumer portal API (the shop locator on tasmac.tn.gov.in): rv-shop/get-shopListBy-DistrictId",
            "official_fetched_at": official_at,
            "mirror": None if no_mirror else "TASMAC Ledger by Reclaim Chennai (tasmac.reclaimchennai.city/shops): trading flag and extra shops",
            "mirror_fetched_at": None if no_mirror else mirror_at,
        },
        "register_shops": n_register, "shops": len(shops), "districts": n_districts,
        "with_location": sum(1 for s in shops if s["lat"] is not None),
        "counts": dict(sorted(counts.items())),
        "cadastral_check": cadastral,
        "note": ("Locations are as published by TASMAC and are not surveyed. conf: ok = no warning, check = at least one warning "
                 "(see why), none = no usable location. taluk_check: ok = inside or within 3 km of the taluk the record names. "
                 "address_check: confirmed = a village named in the address is within 4 km of the point (positive evidence only). "
                 "Both checks run only where cadastral data is loaded."),
    }
    os.makedirs(DATA, exist_ok=True)
    tmp = OUT + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write('{"meta": ' + json.dumps(meta, ensure_ascii=False) + ',\n"shops": [\n')
        f.write(",\n".join(json.dumps(s, ensure_ascii=False, separators=(",", ":")) for s in sorted(shops, key=lambda x: x["no"])))
        f.write("\n]}\n")
    os.replace(tmp, OUT)
    return meta


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--refresh", action="store_true", help="download everything again")
    ap.add_argument("--offline", action="store_true", help="use only the files already in downloads/tasmac/")
    ap.add_argument("--no-mirror", action="store_true",
                    help="skip the Reclaim Chennai ledger: no trading flags, so every shop not marked closed counts as operating")
    ap.add_argument("--harvest-only", action="store_true", help="download only, do not build")
    args = ap.parse_args()

    print("TASMAC consumer API:")
    districts, register, official, official_at = harvest_official(args.refresh, args.offline)
    mirror_rows, mirror_at = (None, None)
    if not args.no_mirror:
        print("Reclaim Chennai ledger (cross-check) ...", end=" ", flush=True)
        mirror_rows, mirror_at = harvest_mirror(args.refresh, args.offline)
        print(f"{len(mirror_rows)} shops")
    if args.harvest_only:
        print(f"Saved to {DL}")
        return 0
    shops, cadastral = build(official, mirror_rows)
    meta = write_output(shops, cadastral, official_at, mirror_at, len(districts), len(register), args.no_mirror)
    print(f"\nWrote {OUT}: {meta['shops']} shops, {meta['with_location']} with a location (the register lists {meta['register_shops']})")
    for k, v in meta["counts"].items():
        print(f"  {k:<28} {v}")
    if cadastral:
        print("Cadastral taluk check:")
        for k, v in cadastral.items():
            print(f"  {k:<64} {v}")
    else:
        print("Cadastral taluk check skipped (needs data/parcels.parquet).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
