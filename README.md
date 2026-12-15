# PlotChoice – land check by survey number (Tamil Nadu)

PlotChoice shows Tamil Nadu survey plots on a map. For any plot it can fetch or read the **EC**, find **loans** (open or released), check **owners** (Patta vs EC), check **road widening**, and prepare a **land report** (PDF) with an AI-written summary.

> **Windows:** follow sections 1–7. **Mac:** see [section 8 – macOS steps](#8-macos-steps) (same app, `.sh` scripts instead of `.bat`).

> **Demo / prototype.** Boundaries come from a 2023–24 TNGIS snapshot and highway lines from public map data, so treat them as a guide, not legal proof. EC, Patta and FMB are fetched live from the government websites.

> **New layout: frontend + backend.** The app is now two parts:
>
> - **`backend\`**: Python. The map API (`server.py`, port 8000), the document fetcher (`backend\fetcher`, port 8001), the map data (`backend\data`), the build tools and the tests. **Every Python command, `.bat` and `.sh` file in sections 2-12 below now lives in `backend\`** (so `cd backend` first, or use the shortcuts below).
> - **`frontend\`**: the React web app (Vite + React + MapLibre). It talks to the backend only through `/api/...`.
> - `legacy\`: the old single-page version, kept only until the React app is signed off. It can be deleted.
>
> **Run for development** (three windows: fetcher, API, React): double-click **`dev.bat`** (macOS: `./dev.sh`), then open **http://localhost:5173**. First time only: `cd frontend` then `npm install` (Node 20+).
>
> **Run on one port** (no Node needed at run time): `cd frontend && npm run build` once, then start the backend as before (`backend\start_all.bat`); the API server also serves the built app at **http://localhost:8000**.
>
> Tests: `cd backend && python -m pytest` (Python) and `cd frontend && npm test` (React).
>
> **EC2 server:** `bash deploy/ec2.sh` installs Docker, builds the map data, creates the demo login and starts everything. The commands for after deployment are in [deploy/README.md](deploy/README.md).
>
> **Map data is not in git.** On a new machine or server (for example a fresh EC2 instance) run `cd backend && python tools/build_all.py` once. It builds whatever is missing and skips the rest (`--list` shows the state). Details, sources and timings: `backend/data/README.md`. It replaces the separate data commands in sections 5, 10 and 10b for a full setup; those commands still work for single steps.

---

## 1. What you need

|                          |                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| **Windows 10 or 11**     | The commands below are for PowerShell / Command Prompt.                                                    |
| **Python 3.11 or 3.12**  | From [python.org](https://www.python.org/downloads/). In the installer, tick **"Add python.exe to PATH"**. |
| **Google Chrome**        | To open the app.                                                                                           |
| **Internet**             | For the map tiles and the government sites (TNREGINET, eservices).                                         |
| **About 2 GB free disk** | Libraries, the Chromium browser and the map data.                                                          |

---

## 2. Check Python first

Open **PowerShell** (Start menu → type `powershell`) and run:

```powershell
python --version
```

- You should see **`Python 3.11.x`** or **`Python 3.12.x`**.
- If you get _"python is not recognized"_, or the Microsoft Store opens: install Python from python.org with **"Add python.exe to PATH"** ticked, then **close and reopen PowerShell**.

```powershell
python -m pip --version
```

This should print a pip version. If it fails, reinstall Python with the default options.

---

## 3. Unzip and open the folder

1. Unzip the file, for example to `C:\PlotChoice`.
2. In PowerShell, go into the folder (the one that contains `server.py`):

```powershell
cd C:\PlotChoice\gl-viewer
```

Use your own path. To check you're in the right place, run `dir`: you should see `server.py`, `index.html`, `setup.bat` and a `fetcher` folder.

---

## 4. Install (one time)

**Easiest:** double-click **`setup.bat`**. Or run the steps yourself in PowerShell:

```powershell
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m pip install -r fetcher\requirements.txt
python -m playwright install chromium
copy fetcher\.env.example fetcher\.env
```

| Step                          | What it does                                                          |
| ----------------------------- | --------------------------------------------------------------------- |
| `requirements.txt`            | Map server libraries (pyarrow, shapely, numpy, pypdf)                 |
| `fetcher\requirements.txt`    | Document fetcher (fastapi, uvicorn, playwright, python-dotenv, pypdf) |
| `playwright install chromium` | The browser the fetcher uses to open TNREGINET / eservices (~150 MB)  |
| `copy … .env`                 | Creates your settings file (step 6)                                   |

---

## 5. Check everything

Double-click **`check_setup.bat`**, or run:

```powershell
python tools\check_setup.py
```

It checks Python, every library, Chromium, the map data, the settings file and the two ports. Fix any **`[FAIL]`** line (it tells you how), then run it again. **`[WARN]`** lines are optional.

**If it says the map data is missing**, build it. This downloads about 840 MB once and takes a few minutes:

```powershell
python tools\add_district.py Pudukkottai Coimbatore
```

---

## 6. Settings (optional): `fetcher\.env`

Open `fetcher\.env` in Notepad. **Everything works without AI keys.** Loans are then read with plain rules on your computer, and the report uses standard wording.

To let AI read owner and lender names and write the report summary, add **one or more** keys:

```ini
EC_USE_AI=true          # AI reads the EC (names, lenders, ownership chain)
UPLOAD_USE_AI=true      # AI reads scanned PDFs / photos of a Patta

AI_ORDER=claude,gemini,groq          # which to try first; the next one takes over if one is busy

ANTHROPIC_API_KEY=your-claude-key    # platform.claude.com (billed separately from a Claude Pro plan)
CLAUDE_MODEL=claude-sonnet-5-5

GEMINI_API_KEY=your-gemini-key       # aistudio.google.com (free tier available)
GEMINI_MODEL=gemini-3.5-flash-lite

GROQ_API_KEY=your-groq-key           # console.groq.com (free tier; text only)
GROQ_MODEL=openai/gpt-oss-120b
```

- Only providers that have a key are used.
- **Privacy:** ECs and Pattas contain owners' names. On free AI plans the provider may use what you send, so use paid plans for real customers. The AI that writes the report summary never receives names.
- **Never share your `.env` file** or screenshots of it.

**TNGIS GI Viewer (Patta + FMB without OTP)** – optional, your own free GI Viewer account (tngis.tn.gov.in):

```ini
GIS_MOBILE=your-10-digit-mobile
GIS_PASSWORD=your-gi-viewer-password
```

PlotChoice asks for the GI Viewer captcha once when it opens; after that Patta, FMB, ULPIN and the sub-division are read without an OTP. Without these lines, Patta / FMB use eservices (OTP).

**Registration cost in the report** (sale deed, % of the higher of sale price / guideline value; confirm the current fee on tnreginet):

```ini
STAMP_DUTY_PCT=7
REG_FEE_PCT=2
```

### One-time data for the map checks (optional)

Each check shows **"Not checked"** in the report until its data is loaded. Run once in the `gl-viewer` folder (needs internet), then restart the map:

```powershell
python tools\build_water.py                    # water bodies (OpenStreetMap)
python tools\build_osm_layers.py               # burial grounds, HT power lines and nearby places:
                                                # schools, colleges, hospitals, bus stands, railway / metro
                                                # stations, airports, IT parks, NH intersections, landfills,
                                                # industrial areas (OpenStreetMap)
python tools\build_groundwater.py --download   # groundwater wells (CGWB)
```

**Better (no busy servers): build all OpenStreetMap layers from one downloaded file.** Download
`southern-zone-latest.osm.pbf` (about 530 MB) from https://download.geofabrik.de/asia/india/southern-zone.html, then:

```powershell
python -m pip install osmium
python tools\build_osm_from_pbf.py C:\Users\you\Downloads\southern-zone-latest.osm.pbf
```

This writes water bodies, burial grounds, power lines and nearby places in one go (10–30 minutes). Add `--all` for the whole of
Tamil Nadu, `--low-memory` on 8 GB laptops. Re-download and re-run monthly to stay current.

These files land in `data\` – keep them when you zip the folder, and the other person doesn't need to run this.

---

## 7. Start the app

You need **two programs running**: the **document fetcher** (port 8001) and the **map** (port 8000).

### Easiest

Double-click **`start_all.bat`**. It opens both in their own windows and then opens Chrome at http://localhost:8000. The first start takes 30–60 seconds while the map loads.

### Or by hand (two PowerShell windows)

**Window 1 – document fetcher:**

```powershell
cd C:\PlotChoice\gl-viewer\fetcher
python -m uvicorn main:app --port 8001
```

Wait for `Uvicorn running on http://127.0.0.1:8001`.

**Window 2 – map:**

```powershell
cd C:\PlotChoice\gl-viewer
python server.py
```

Wait for `Open http://localhost:8000`, after "Loaded … parcels".

Then open **http://localhost:8000** in Chrome. **Keep both windows open** while you use the app. To stop, press **Ctrl+C** in each window.

> **No internet access to the government sites?** Use `start_mock_fetcher.bat` instead of the real fetcher. It gives fake data: Patta OTP `123456`, EC captcha `ABCD`.

---

## 8. macOS steps

Same app, same features. Use **Terminal** and the `.sh` scripts instead of the `.bat` files.

### 8.1 Check / install Python

Open **Terminal** (Spotlight: ⌘ Space → type `terminal`) and run:

```bash
python3 --version
```

- You need **Python 3.11 or 3.12**.
- If it's missing or older, install it from [python.org/downloads/macos](https://www.python.org/downloads/macos/) (the macOS 64-bit universal installer works on Intel and Apple Silicon), or with Homebrew: `brew install python@3.12`.
- **If you installed from python.org:** open **Applications → Python 3.12** and double-click **`Install Certificates.command`**. Without it, Python can't make secure (HTTPS) connections, so AI calls and data downloads fail with `CERTIFICATE_VERIFY_FAILED`.
- Also install **Google Chrome**.

### 8.2 Unzip and go to the folder

```bash
cd ~/Downloads/gl-viewer          # use your own path – the folder that contains server.py
ls                                # you should see server.py, index.html, setup.sh, fetcher/
chmod +x *.sh                     # unzipping can remove the "run" permission from the scripts
```

### 8.3 Install (one time)

```bash
./setup.sh
```

This creates a **virtual environment** in `.venv` (a private Python just for PlotChoice; Homebrew's Python doesn't allow installing packages system-wide), installs both sets of libraries and Chromium, creates `fetcher/.env`, and runs the setup check.

<details><summary>Or by hand</summary>

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m pip install -r fetcher/requirements.txt
python -m playwright install chromium
cp fetcher/.env.example fetcher/.env
```

</details>

### 8.4 Check everything

```bash
./check_setup.sh
```

Fix any **`[FAIL]`** lines; each one shows the command to run. If map data is missing: `./add_district.sh Pudukkottai Coimbatore`.

### 8.5 Settings (optional)

```bash
open -e fetcher/.env              # opens it in TextEdit
```

Same settings as on Windows (section 6).

### 8.6 Start

```bash
./start_all.sh
```

It starts the fetcher and the map, waits until the map is ready (30–60 s), and opens http://localhost:8000. **Keep the Terminal window open.** **Ctrl+C** stops both. Logs go to `logs/fetcher.log` and `logs/map.log`.

<details><summary>Or by hand (two Terminal windows)</summary>

```bash
# Window 1 – fetcher
cd ~/Downloads/gl-viewer && source .venv/bin/activate
cd fetcher && python -m uvicorn main:app --port 8001

# Window 2 – map
cd ~/Downloads/gl-viewer && source .venv/bin/activate
python server.py
```

Then open http://localhost:8000.

</details>

Other scripts: `./start_mock_fetcher.sh` (fake data: OTP `123456`, captcha `ABCD`) and `./add_district.sh --list` or `./add_district.sh Chennai`.

**Gazette reader on a Mac:**

```bash
source .venv/bin/activate
export GEMINI_API_KEY="your-key"
python tools/extract_gazette.py ~/Downloads/notice.pdf "https://source-of-the-notice"
```

### 8.7 Mac troubleshooting

| Problem                                                     | Fix                                                                                                                |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `permission denied: ./setup.sh`                             | `chmod +x *.sh`, or run `bash setup.sh`                                                                            |
| `error: externally-managed-environment`                     | You're installing outside the venv. Use `./setup.sh`, or run `source .venv/bin/activate` first.                    |
| `CERTIFICATE_VERIFY_FAILED`                                 | Applications → Python 3.12 → double-click **Install Certificates.command**                                         |
| `xcrun: error: invalid active developer path`               | `xcode-select --install`, then run `./setup.sh` again                                                              |
| "cannot be opened because the developer cannot be verified" | Run the scripts from Terminal (`./setup.sh`), not by double-clicking in Finder.                                    |
| Port 8000 in use (AirPlay Receiver on newer macOS)          | System Settings → General → AirDrop & Handoff → turn off **AirPlay Receiver**, or stop whatever is using the port. |
| Everything else                                             | See the Windows troubleshooting table in section 12; the fixes are the same.                                       |

---

## 9. Using it

| Do this                                                                               | What happens                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Go to district…** or search a **village** (or taluk) + **survey no.** → **Find**    | Zooms to the plot. Survey numbers show when you zoom in close.                                                                                                                                                                                                                                                                                                |
| **Click a plot**                                                                      | The panel shows district, taluk, village, survey, area, neighbours, **road widening** and the **distance to the nearest TASMAC shops**.                                                                                                                                                                                                                                                                     |
| **EC** tile                                                                           | Fetches the EC from TNREGINET: it picks the SRO and village, and **you type the captcha**. Loans are checked automatically.                                                                                                                                                                                                                                   |
| **Patta / FMB** tiles                                                                 | Fetches from eservices with an **OTP to your mobile**. eservices limits how often you can do this.                                                                                                                                                                                                                                                            |
| **Land report** tile                                                                  | First asks **what to fetch** (eservices / OTP checks start unticked). Then runs: EC (captcha) → Patta + FMB from TNGIS (no OTP) → guideline value → A-Register (OTP, optional) → Waqf (captcha) → report, with **Open in new window** and **Download PDF**. Everything fetched is saved in the browser for 30 days, so the same plot never costs another OTP. |
| **Patta + FMB (TNGIS)** tile                                                          | Owners, land details, sub-division, ULPIN, Patta PDF and FMB PDF from your GI Viewer login.                                                                                                                                                                                                                                                                   |
| **Land type** (A-Register), **TSLR (town)**, **Waqf land**, **Guideline value** tiles | One check each. A-Register / TSLR: OTP. Waqf: captcha. Guideline value: nothing to type.                                                                                                                                                                                                                                                                      |
| Road widening, Water body, Groundwater, HT power line, Burial ground                  | Shown as soon as you click a plot (map data, nothing to type).                                                                                                                                                                                                                                                                                                |
| **Upload EC / Patta** (top bar)                                                       | Upload a PDF you already have. PlotChoice reads it, finds the plot on the map, checks loans and owners, and makes the report. A **Patta** upload starts the EC fetch by itself. If the plot isn't on the map: **Make the report from the document only**.                                                                                                     |

**Download PDF:** in Chrome's print window choose **Save as PDF**, and tick **Background graphics** so the colours print.

---

## 10. All of Tamil Nadu (statewide map)

```powershell
python tools\build_statewide.py
```

Builds every district into its own folder (`data\districts\`), first run about 30–60 minutes and ~3 GB of disk.
The map server then works statewide on a normal laptop: a district loads the first time you look at it
(a few seconds), and only the last 3 stay in memory (`MAX_DISTRICTS=3`; raise it if you have lots of RAM).
Village outlines are sent only for the area on screen; zoomed far out you see district outlines.
About 770,000 plots in the source have no LGD district code – the build puts them back in their district
using the TN revenue district code.

To go back to the old single-file mode, delete `data\districts\index.json`.

After building statewide, rebuild the OpenStreetMap layers for the whole state too:

```powershell
python tools\build_osm_from_pbf.py C:\path\to\southern-zone-latest.osm.pbf --all
```

## 10b. Add more districts (old single-file mode)

The map only shows the districts you've loaded (shown in the top-bar label).

```powershell
python tools\add_district.py --list          # all 38 districts
python tools\add_district.py Chennai          # keeps the current ones and adds Chennai
```

Then restart `python server.py` and press **Ctrl+F5** in Chrome.

- Memory: about 3 GB of RAM per million plots. The script warns above ~700,000 plots.
- **Chennai city:** the data has no names for city villages, so they show as e.g. _"Velachery · village 089"_. You can add names in `data\village_names_override.json`.

---

## 11. Road widening notices (optional)

The road check uses national-highway lines with a modelled 60 m corridor. To add official gazette notices (NH Act 3A/3D, TN Highways Act s.15) from a notice PDF:

```powershell
$env:GEMINI_API_KEY="your-key"
python tools\extract_gazette.py "C:\path\to\notice.pdf" "https://source-of-the-notice"
```

Add `--dry-run` to preview without saving. Notices are saved in `data\road_notifications.json`.

---

## 12. Troubleshooting

| Problem                                                | Fix                                                                                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `python` is not recognized                             | Install Python with **"Add python.exe to PATH"**, then reopen PowerShell.                                                             |
| Patta dialog says **"Document fetcher not reachable"** | The fetcher isn't running. Start window 1 (step 7).                                                                                   |
| **New district not showing** after `add_district.py`   | Restart `python server.py`, then in Chrome press **Ctrl+Shift+Delete** → clear _Cached images and files_ → reload.                    |
| `UnicodeDecodeError` when starting the map             | Use the latest `server.py`, or start with `start_map.bat` (it sets UTF-8).                                                            |
| **Port already in use**                                | It's probably already running in another window. Close it, or restart the PC.                                                         |
| eservices: **too many requests** / district list empty | eservices is limiting your connection. Wait 30–60 minutes and try once. Or download the Patta yourself and use **Upload EC / Patta**. |
| EC: **"Data Availability Period"** pop-up              | Handled automatically: the dates are adjusted to what TNREGINET holds.                                                                |
| EC: **"No Documents registered"**                      | That's a nil EC (no deeds in that period). Check the SRO and village picked.                                                          |
| Fetcher shows `AI busy (503)`                          | The AI provider is overloaded. PlotChoice switches model or provider, then falls back to rules. Try again in a few minutes.           |
| `[ec-loans] … 400 … temperature` (Claude)              | Use the latest `fetcher\services\ec_loans.py`.                                                                                        |
| Want to watch the fetcher's browser                    | In `fetcher\.env` set `PLAYWRIGHT_HEADLESS=false`.                                                                                    |
| Debug screenshots                                      | Saved in `fetcher\debug\` when a portal step fails.                                                                                   |

---

## 13. What's in the folder

```
gl-viewer\
├─ frontend\                      ← React web app (npm run dev / npm run build)
│  ├─ src\map\                    MapLibre map, layers, data loaders
│  ├─ src\panel\                  plot panel and map checks
│  ├─ src\docs\                   EC, Patta, FMB, TNGIS, Waqf, Upload ... dialogs, land-report chain
│  ├─ src\report\                 land report page, preview modal, scoring logic
│  ├─ src\store\, src\lib\        shared state, API client, helpers
│  └─ src\styles\                 the original CSS
├─ backend\                       ← Python
│  ├─ server.py, roads.py, parcel_store.py, environment.py, fetcher_bridge.py   map API (port 8000)
│  ├─ data\                       map data (plots, villages, highways, notices)
│  ├─ fetcher\                    document fetcher (port 8001): routes\, services\, data\, .env
│  ├─ tools\                      add_district, build data, build_tasmac, gazette reader, mock fetcher, check_setup
│  ├─ tests\
│  └─ *.bat / *.sh                setup, check_setup, start_all, start_map, start_fetcher, add_district
├─ docs\                          tasmac_findings.md: how the TASMAC shop distance works, its sources and limits
├─ legacy\                        the old vanilla-JS page (delete after sign-off)
└─ dev.bat, dev.sh                start fetcher + API + React dev server
```

### Where the data comes from

| Data                             | Source                                                            | Freshness                            |
| -------------------------------- | ----------------------------------------------------------------- | ------------------------------------ |
| Plot boundaries, survey numbers  | TNGIS cadastral snapshot (GitHub: ramSeraph/indian_cadastrals)    | 2023–24 copy                         |
| Village / taluk / district names | LGD directory (GitHub: planemad/india-local-government-directory) | A few years old                      |
| National highway lines           | GitHub: datta07/INDIAN-SHAPEFILES                                 | Several years old; modelled corridor |
| EC                               | tnreginet.gov.in                                                  | Live                                 |
| Patta, FMB                       | eservices.tn.gov.in                                               | Live                                 |
| TASMAC shop positions, status    | TASMAC consumer portal API; TASMAC Ledger (Reclaim Chennai)       | When you build it (see below)        |
| Uploaded EC / Patta              | Your file                                                         | As current as the document           |

### TASMAC shop distance

The plot panel and the land report show how far a plot is from the nearest operating TASMAC shops. The shop list is built on your machine, takes about two minutes and is not part of the repository, because TASMAC's terms ask for written permission before commercial reproduction of its content. Read the terms section of `docs/tasmac_findings.md` before you use the list commercially or share the file.

```powershell
python tools\build_tasmac.py             # download the shop list and build data\tasmac_shops.json
python tools\build_tasmac.py --offline   # rebuild from the files already downloaded
```

On a Mac use `.venv/bin/python tools/build_tasmac.py`. Then restart `python server.py` and hard-reload the page. Without `data\tasmac_shops.json` the panel says "data not loaded" and the report says "Not checked".

---

## 14. Before you zip and share

- **Delete or empty `fetcher\.env`.** It holds your API keys **and your GI Viewer login** (`GIS_MOBILE`, `GIS_PASSWORD`). Send `fetcher\.env.example` instead – the other person adds their own.
- You can leave out `downloads\` (about 840 MB of source files; only needed to add districts), `fetcher\downloads\`, `fetcher\debug\`, `logs\`, `.venv\` (a Mac's private Python, which can't be copied to another computer) and every `__pycache__` folder.
- **Keep `data\`.** Without it the other person must run `add_district.py`, which downloads ~840 MB.
- `data\tasmac_shops.json` is TASMAC content: read the terms section of `docs\tasmac_findings.md` before you share it outside your team.
