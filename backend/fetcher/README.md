# Document fetcher (Patta / Chitta, FMB sketch, EC)

The map's **Patta**, **FMB** and **EC** buttons call this service on port 8001.
It drives a real Chromium (Playwright) on the government portals. The user does the one human step:

| Document | Portal | Human step |
|---|---|---|
| Patta / Chitta (by **survey no.** or patta no.) | eservices.tn.gov.in | OTP to the user's mobile |
| FMB sketch (by survey no.) | eservices.tn.gov.in | OTP |
| EC (by survey no.) | tnreginet.gov.in | captcha image |

## Run (Windows, PowerShell)
```
cd "...\gl-viewer\fetcher"
python -m pip install -r requirements.txt      # once
python -m playwright install chromium          # once
Copy-Item .env.example .env                    # once
python -m uvicorn main:app --port 8001
```
Check: http://localhost:8001/health → `{"status":"ok"}`

## Files
```
main.py                         FastAPI app: 3 routers + /health + background cleanup
core/config.py                  .env settings (PLAYWRIGHT_HEADLESS, ESERVICES_IGNORE_TLS, TNREGINET_PROXY_ORIGIN)
core/errors.py                  FetchError -> HTTP error
core/session_store.py           one browser per search, max 6 at once, cleanup every 60 s, PDFs deleted after 15 min
routes/view_patta_routes.py     /api/view-patta/  hierarchy · villages · start-search · submit-otp · download/{sid}
routes/fmb_routes.py            /api/fmb/         hierarchy · villages · start-search · submit-otp · results/{file}
routes/ec_routes.py             /api/ec/          hierarchy · villages · find-village · document-sros · start-search · submit-captcha · download/{sid}
services/eservices_ajax.py      village lists DIRECT via the page's own ajax call (no browser, 3 requests)
services/eservices_shared.py    district/taluk/village lists (direct first, browser fallback) + open_form()
services/view_patta_service.py  Patta flow (search_by "survey" or "patta")
services/fmb_service.py         FMB flow
services/ec_service.py          EC flow + find_village (village -> SRO from the cache)
services/html_table.py          reads the patta result table
data/                           district/taluk + SRO hierarchies, cached village lists (~31,000 EC villages)
scripts/test_eservices_ajax.py  tests the direct village call and shows the raw reply
scripts/diagnose_eservices.py   opens eservices in a VISIBLE browser (3 setups) and reports what fails
```

## Settings (.env)
| Setting | Default | Meaning |
|---|---|---|
| `PLAYWRIGHT_HEADLESS` | `true` | `false` = watch the browser (debugging, first runs) |
| `ESERVICES_IGNORE_TLS` | `true` | eservices certificate is expired; Patta/FMB need this |
| `TNREGINET_PROXY_ORIGIN` | empty | optional proxy for tnreginet |
| `MAX_SESSIONS` | `6` | searches at once (~300 MB RAM each) |
| `DOWNLOAD_RETENTION_SECONDS` | `900` | fetched PDFs deleted after 15 min |

## When something fails
- Error mentions `debug\...png` → open that screenshot to see what the portal showed.
- Patta/FMB village list fails → `python scripts\test_eservices_ajax.py` (3 requests) and read its output.
- "HTTP 429 – too many requests" → the portal is rate-limiting your connection: wait 30–60 min.
- Survey-number Patta is new: watch it once with `PLAYWRIGHT_HEADLESS=false`.
- Not yet done: OTP abuse guard (only the logged-in user's verified mobile) – needed before real users.

## Taken from the original PlotChoice fetcher
Same Patta / FMB / EC logic and data. Left out for now (add back later when needed): CERSAI, court
cases, temple (HR&CE), WAQF, guideline value, taxes, TSLR, RERA/CMDA registries, forms, stamp duty,
SRO finder. Changes: survey-number Patta, EC village→SRO lookup, form opening in new tab/iframe with
debug screenshots, portal alert text returned, session cap + cleanup, `ESERVICES_IGNORE_TLS` default true.
