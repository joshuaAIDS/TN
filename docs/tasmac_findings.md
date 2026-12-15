# TASMAC shop distance: how it works and how far to trust it

Branch `feature/tasmac-distance`. Shop data fetched 2026-11-08. Nothing here is legal advice, and neither is the feature: it is a map check, like the water body and power line checks.

covered: 38 of 38 TASMAC districts fetched; 4,760 of the 4,852 shops in TASMAC's register are in the shop file, and the other 92 have no district, no address and no position in any source (see Limits); 3 of 3 loaded districts (Chennai, Coimbatore, Pudukkottai) checked against the cadastral taluks. Facts marked "inferred" were not confirmed by a source.

## Table of Contents

- [What was added](#what-was-added)
- [Terms and licensing: read this first](#terms-and-licensing-read-this-first)
- [Where the shop data comes from](#where-the-shop-data-comes-from)
- [How the distance is worked out](#how-the-distance-is-worked-out)
- [How accurate it is](#how-accurate-it-is)
- [Limits: what the number does not tell you](#limits-what-the-number-does-not-tell-you)
- [Decisions taken without asking](#decisions-taken-without-asking)
- [Not done in this branch](#not-done-in-this-branch)
- [Refresh and test](#refresh-and-test)

## What was added

When you click a plot, or open a land report, PlotChoice now says how far the plot boundary is from the nearest operating TASMAC shop, and how many operating shops lie within 500 m, 1 km, 2 km and 5 km.

- Plot panel: a **TASMAC shop** tile and a result row with the nearest shop (direction, shop number, taluk, address), the next four nearest, the counts, any warning about a doubtful position, and a link that zooms the map to show the plot and the nearest shop together.
- Map: a dashed line from the plot boundary to the nearest shop with its distance, and an optional **TASMAC shops (zoom in)** layer from zoom 11. Purple dots are trading shops, grey dots are closed, not trading or unknown shops, and a faded dot means the position is in doubt.
- Land report: a **TASMAC shops** section with the same facts, the source and the caveat, plus one sentence in the summary. The risk score is not changed. When the shop list is not loaded the section says **Not checked**, never a clean result.
- Server: `TasmacShops` in `environment.py`, a `tasmac` field on `/api/parcel` and `/api/find`, and `/api/tasmac?bbox=` for the map layer. `tools/build_tasmac.py` builds `data/tasmac_shops.json`.
- Tests: `tests/map_server/test_tasmac.py` (34 tests) and one browser test in `tests/web/test_ui_smoke.py`.

Worked example, the demo plot (Vilathuppatti, survey 369): the nearest operating shop is 3.84 km east (shop 6676, Kulathur taluk), there is none within 2 km, and one within 5 km.

## Terms and licensing: read this first

TASMAC publishes terms of use on its site (the `termservice` page of tasmac.tn.gov.in). Two points matter here. They allow use of the site for lawful personal and informational purposes, and they say that reproduction of its content for commercial use requires prior written permission. The shop list shown by its locator is TASMAC content, so PlotChoice reports that print shop numbers and addresses, or a repository that carries the shop file, may fall under that sentence. Whether a given use counts as commercial reproduction is a legal question this branch does not answer.

What was checked, on 2026-11-08:

| Item | Finding |
| --- | --- |
| TASMAC terms of use | Personal and informational use allowed. Commercial reproduction needs prior written permission. Scraping "in violation of applicable policies" is not allowed. The terms of use, the disclaimer and the privacy policy were read in full; none of them sets any other rule on API use or crawling. The site's other pages (acts and rules, downloads, notices) were not read. |
| TASMAC disclaimer | Shop and stock information shown by the locator is indicative and may change without notice. The official signed document prevails. |
| robots.txt on tasmac.tn.gov.in | The path returns the web app's own page, so no crawl rules are published. |
| robots.txt on the two API hosts (dashboard-api.tasmace2e.in, shopdashboard-api.tasmace2e.in) | HTTP 404: no rules published. |
| API access | Public. No login, key or captcha is used or bypassed. The build tool identifies itself, waits two seconds between requests, retries three times and caches everything: 41 requests in all (38 district lists, the district list, the register and the Ledger page). |
| robots.txt on tasmac.reclaimchennai.city (the TASMAC Ledger) | Allows all paths for ordinary clients, with the content signals search=yes, ai-train=no, use=reference, and refuses named AI training crawlers. The build tool is not a crawler, reads one page, and nothing is used to train a model. The distance numbers, not the Ledger's text, go into the AI summary of the report. |

What this branch did about it, and what is left for the owner:

- `data/tasmac_shops.json` is listed in `.gitignore`, so TASMAC content is not committed or pushed by accident. Each machine builds its own copy with one command. Remove that line only once the owner has settled permission.
- The risk score does not use TASMAC data, so the report works with or without it.
- Recommended before any commercial use: ask TASMAC for written permission to show shop positions in reports. If the answer is no, delete `data/tasmac_shops.json` and the feature shows "data not loaded" and "Not checked" without any code change.
- If the owner prefers not to depend on the TASMAC Ledger at all, build with `--no-mirror`. Then no shop has a trading flag and every shop not marked closed counts as operating, which overstates what is open.

## Where the shop data comes from

| Source | What it gives | How it is used |
| --- | --- | --- |
| TASMAC consumer portal API (the shop locator on tasmac.tn.gov.in is a front end over it) | Shop number, address, taluk, mall flag, latitude and longitude for every shop, one list per district | The only source of positions. Fetched for 38 of 38 districts. |
| TASMAC Ledger by Reclaim Chennai (tasmac.reclaimchennai.city/shops), an independent copy of the same consumer feed | Trading status per shop (trading, not trading, closed), and 20 shops the district lists leave out | The trading flag, and those 20 shops. Its coordinates are identical to the portal's for every shop that has a fix in both, so they are not an independent check of position. |
| TNGIS state GIS server | TASMAC geotags and the sensitive facilities within 500 m of each shop, according to the Ledger's method page | Not used: it needs the GI Viewer login, and pulling it in bulk was not asked for. A possible later source of an independent position check. |

The portal calls, as TASMAC's own web app makes them: `POST https://shopdashboard-api.tasmace2e.in/api/rv-shop/get-districtList`, `get-shopList` (the register of shop numbers) on the same host, and `POST https://dashboard-api.tasmace2e.in/api/rv-shop/get-shopListBy-DistrictId` with `{"i_DistrictId": n}` for each district. Positions arrive as text and are validated: a position of 0,0 (a known defect, which the Ledger also reports) or outside Tamil Nadu is dropped.

What is in the file:

| Count | Value |
| --- | --- |
| Shops in the register | 4,852 |
| Shops in the file (district lists plus the Ledger) | 4,779, of which 4,753 have a position |
| Status from the Ledger | trading 3,930, closed 708, not trading 61, unknown 80 |
| Position grade | ok 4,713, check 40, none 26 |
| Trading shops with no position | 23 across the state (Chennai 3, Coimbatore 1, Pudukkottai 1) |

| District | Shops | With a position | Trading | Position in doubt |
| --- | --- | --- | --- | --- |
| Pudukkottai | 130 | 129 | 106 | 0 |
| Chennai | 370 | 366 | 309 | 4 |
| Coimbatore | 284 | 283 | 212 | 1 |

## How the distance is worked out

- The plot boundary comes from the TNGIS cadastral snapshot already in the app. The distance is from the **boundary**, not the centre, and is 0 when the shop's point lies inside the plot.
- Plot and shops are put into a flat metric plane centred on the plot, using the WGS84 ellipsoid's metres per degree, then measured with GEOS. The result is a straight line, rounded to 10 m, never a road distance.
- The direction is the compass point from the plot centre. Nothing farther than 50 km is reported.
- Only shops the Ledger marks **trading** count as operating. Closed, not trading and unknown shops within 1 km are mentioned on a separate "not counted" line.
- Trading shops that have no published position cannot be measured. They are counted per district and shown ("N operating shops in this district have no published position"), so the count is never silently short. The district name is matched as text, so a district whose name differs between the cadastral data and TASMAC would show 0 here; the distances themselves are not affected.
- Cost: about 0.6 ms per plot (20,000 random plots in 11.3 s, slowest 2.2 ms, no errors, including MultiPolygon and other unusual shapes), so it runs on every plot lookup.

## How accurate it is

| Check | Result |
| --- | --- |
| Metric against an independent formula (automated test) | Five shop and plot pairs 1 to 25 km apart: the rounded distance is within 6.5 m of Vincenty's formula on the WGS84 ellipsoid (5 m of that is the rounding). |
| TASMAC's own nearby-shops endpoint (`get-Nearby-ShopDetails`), one request on 2026-11-08 for the centre of plot 373 | Our five nearest operating shops appear in TASMAC's list in the same order, with two closed shops (6666 and 6546) in between that we do not count. Our distances differ from TASMAC's by 0 to 30 m (0.0 to 0.5 percent). |
| Why they differ | TASMAC's values equal a spherical-earth haversine rounded to 0.01 km (3.963, 5.868, 6.681, 7.702 and 8.034 km become 3.96, 5.87, 6.68, 7.70 and 8.03). Ours are on the ellipsoid (3.97, 5.84, 6.68, 7.68 and 8.01 km), which is the better match for GPS positions. |
| Positions against the cadastral map (778 shops in the three loaded districts) | 766 sit inside or within 3 km of the taluk their own record names. 12 sit farther out (Chennai 5, Coimbatore 6, Pudukkottai 1) and are flagged. 345 also have a village named in the address within 4 km of the point (positive evidence only; a miss proves nothing and never lowers confidence). |
| Positions against a second government dataset | Not done by us. The Ledger's own method page reports that of 4,520 shops with a fix in both the consumer feed and the TNGIS layer, 3,966 agree within 1 km with a median gap of about 22 m. That leaves 554 (about 12 percent) more than 1 km apart. This is a third party's figure, not ours. |

Every shop gets a grade. **ok** means no warning. **check** means at least one warning, shown in plain words on the plot and in the report (mapped far from, or outside, its own taluk; only in the secondary copy; missing from TASMAC's district list; rounded coarsely; the two copies disagree). **none** means no usable position. When the nearest shop is graded check, the panel and the report say that its distance may be wrong, and the counts say how many shops within 2 km are in doubt.

## Limits: what the number does not tell you

- It is a straight line between the plot boundary and the point TASMAC published for the shop. TASMAC does not say how that point was captured. The road distance is longer, and a shop on the far side of a river or railway line can be much farther to reach.
- TASMAC's own locator lists closed shops as well. Ours does not count them, so TASMAC's nearby list can show shops that ours leaves out (for example shops 6666 and 6546 near plot 373, both closed in the Ledger).
- The trading flag comes from the Ledger, which infers it from TASMAC's live stock feed. It can be wrong or late. 80 shops have no status and are not counted as operating.
- 92 entries in TASMAC's register have no district and appear in neither the district lists nor the Ledger, so they have no position. Inferred: retired or unassigned numbers. The register gives no status for them.
- Shops that opened, closed or moved after 2026-11-08 are not reflected until the file is rebuilt.
- The plot boundary is the TNGIS snapshot (2023-24 copy). A boundary can be off by a few metres, which matters only for shops very close to a plot.
- Only the three loaded districts have cadastral data, so only they got the taluk and address checks. Other districts keep the checks that need no outside data.
- The report is not legal advice and says so. TASMAC siting rules (distance from schools, places of worship and the like) are not checked here.

## Decisions taken without asking

The brief said to decide and not to ask. These are the choices that affect accuracy or licensing, so the owner can reverse any of them:

- Use TASMAC's public portal API as the source of positions, not the page text. Use the Ledger only for the trading flag and 20 extra shops.
- Keep the shop file out of git (see the terms section).
- Count only trading shops as operating, and say how many others were left out. Unknown status is not counted.
- Measure from the plot boundary on the ellipsoid and round to 10 m. TASMAC's own API rounds a spherical distance to 0.01 km, which is also 10 m.
- Show a plot as "warn" (tinted tile and row, report tag) when the nearest operating shop is within 500 m. This is display only. It is not a verdict, and the risk score ignores it.
- Do not use the TNGIS login to pull the TASMAC layers.

## Not done in this branch

- The master-plan viewer work from the brief (reverse engineering plan.reclaimchennai.city, land-use polygons, a PlotChoice master-plan layer) and the design note for national highway acquisition and HT line data were not started. This branch is the TASMAC distance feature only.
- No licensing check was needed or made for TNGIS or DTCP data, because this feature uses neither.
- Nothing was committed or pushed. The map server on port 8000 needs a restart to serve the new field, and the browser tab a hard reload.
- Nine tests already fail on the base commit: five snapshot comparisons in `tests/map_server/test_map_api_baseline.py`, the bridge whitelist test, one loan-rules test and two report-flow browser tests. The same nine fail here and no others. This branch adds 35 tests and none of them fails.

## Refresh and test

On macOS or Linux from the project folder (on Windows use `python tools\build_tasmac.py`):

```bash
.venv/bin/python tools/build_tasmac.py             # fetch (about two minutes) and rebuild data/tasmac_shops.json
.venv/bin/python tools/build_tasmac.py --offline   # rebuild from the files already in downloads/tasmac/
.venv/bin/python tools/build_tasmac.py --refresh   # fetch everything again
```

Restart `python server.py` afterwards, then reload the page with a hard refresh. Tests:

```bash
.venv/bin/python -m pytest tests/map_server/test_tasmac.py
.venv/bin/python -m pytest tests/web/test_ui_smoke.py -k tasmac
```

The tests that read the real shop file skip themselves when it has not been built.
