# DevOps handoff: hosting re-legal-demo (PlotChoice land-check map)

Goal: host it properly at the **lowest possible cost**, defined in Terraform. **Nothing is deployed yet.**
This document is the information DevOps needs to build and run it.

## 1. Branches

| Branch | What it is |
|---|---|
| `main` | New code: React frontend (`frontend/`) + Python backend (`backend/`). Old viewer kept in `legacy/`. |
| `legacy-main` | The previous `main` (static viewer + `server.py` at repo root). The existing GitHub Actions auto-deploy (`.github/workflows/deploy.yml`) now triggers on **`legacy-main`**, not `main`. |

`main` has **no** auto-deploy. Both the old root `Dockerfile` / `docker-compose.yml` (legacy layout) and the new `deploy/` files exist on `main`. Use only the new ones for `main`.

## 2. Recommended architecture (cheapest sensible)

**One EC2 instance, everything in Docker, Terraform for the infrastructure.** No Amplify, no ALB, no ECS/Fargate.

- The backend cannot be serverless or on Amplify. It needs headless Chromium (Playwright), a lot of RAM, and a local disk of map data (GBs).
- Amplify would only host static files, which nginx on the same box serves for free. It would also add CORS and a second pipeline for almost no saving.
- Option: reuse the existing shared EC2 box (runs `ocr-legal-app` and `RE-Backend`, with a shared `nginx` container for TLS and routing). That costs about $0 extra if it has the RAM and disk. Otherwise create a new one.

### Terraform scope (small)
- 1 x EC2 (Ubuntu 22.04, `ap-south-1`), 1 x Elastic IP
- Security group: **80 and 443 only** (22 restricted to a known IP or use SSM). Never expose 8000 or 8001.
- 1 x gp3 EBS data volume (map data, about 30 GB)
- IAM role (SSM access, optionally ECR/S3 read)
- Optional: EventBridge schedule to start the instance in working hours and stop it at night (demo use). While stopped you pay only for EBS.

### Cost levers
1. Share the existing box if it has capacity.
2. Instance size: start with `t3.large` (8 GB) or `t4g.large` (ARM, about 20% cheaper; images must then be built for arm64). The old README used `t3.xlarge` (16 GB). Load-test before choosing: each concurrent Chromium search uses about 150-300 MB (`MAX_SESSIONS`).
3. Stop the instance outside working hours if this is a demo, not an always-on product.
4. No ALB (about $16/month). Terminate TLS on the box with Caddy or nginx + Let's Encrypt.
5. Use GHCR for images (free), not ECR.
6. Build only the districts needed (`MAX_DISTRICTS`, section 5).

## 3. Services (existing `deploy/docker-compose.yml`)

Run from repo root: `docker compose -f deploy/docker-compose.yml up -d --build`

| Service | Image / Dockerfile | Port | Notes |
|---|---|---|---|
| `web` | `deploy/Dockerfile.frontend`: Node 20 builds the Vite app, nginx 1.27 serves `dist/` | 80 (public) | Proxies `/api/` to `api:8000` (`proxy_read_timeout 180s`, `client_max_body_size 22m`). Has basic auth via `deploy/htpasswd`. |
| `api` | `deploy/Dockerfile.backend`, command `python server.py` | 8000 (internal) | Map API. Mounts `backend/data` read-only. `FETCHER_URL=http://fetcher:8001`. |
| `fetcher` | same image, `uvicorn main:app --port 8001` in `backend/fetcher` | 8001 (internal) | FastAPI + Playwright Chromium. `shm_size: 1gb` is required. Loads `backend/fetcher/.env`. |

Backend base image: `mcr.microsoft.com/playwright/python:v1.49.0-jammy` (large, several hundred MB to 1+ GB).

TODOs for DevOps:
- Add a TLS layer (Caddy or certbot) and a domain. The compose file serves HTTP on port 80 only.
- Add health checks to the compose services. None exist yet.
- Basic auth is currently the only access control: `htpasswd -c deploy/htpasswd demo` (the file is gitignored, so create it on the server).

## 4. Configuration and secrets

Secrets live on the server only, never in git or in the image.

`backend/fetcher/.env` (template: `backend/fetcher/.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `PLAYWRIGHT_HEADLESS` | `true` | Must be `true` on a server |
| `ESERVICES_IGNORE_TLS` | `true` | eservices.tn.gov.in has an expired certificate; needed for Patta/FMB |
| `TNREGINET_PROXY_ORIGIN` | empty | Optional proxy for tnreginet.gov.in |
| `MAX_SESSIONS` | `6` | Concurrent Chromium searches (about 150-300 MB each). Drives RAM sizing. |
| `DOWNLOAD_RETENTION_SECONDS` | `900` | Fetched PDFs are deleted after this |
| `EC_USE_AI`, `UPLOAD_USE_AI` | `false` | Optional AI features |
| `AI_ORDER`, `CLAUDE_MODEL` | `claude,gemini,groq`, `claude-sonnet-5-5` | AI provider order and model |
| `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY` | empty | **Secrets**, only if AI is enabled |
| `GIS_MOBILE`, `GIS_PASSWORD` | empty | **Secrets**: optional TNGIS account |

Compose env for `api`: `HOST=0.0.0.0`, `FETCHER_URL`, `MAX_DISTRICTS=3` (districts kept in memory; raise only if RAM allows).
Suggested secret store: SSM Parameter Store (free tier) written into the `.env` at boot.

## 5. Map data (the big, non-obvious part)

`backend/data/` is **not in git**; it is generated. Without it the map API has nothing to show.

- **Fastest and cheapest:** build once on a laptop and copy it:
  `rsync -az backend/data/ ubuntu@<host>:~/gl-viewer/backend/data/` (about 1.1 GB for the demo districts).
- **Or build on the server:** `cd backend && python tools/build_all.py` (1-2 h, about 3 GB disk and about 850 MB download for statewide). Safe to re-run; it skips what exists (`--list` shows status).
- Keep it on the **gp3 data volume** (or S3 plus a sync at boot) so it survives instance replacement. Do not rebuild it inside every Docker build.
- Build inputs are public third-party sources (GitHub cadastral data, Geofabrik OSM PBF about 530 MB, CGWB PDFs). A rebuild later can differ from today's data.
- `tasmac_shops.json` is opt-in only: TASMAC's terms require written permission for commercial reproduction (see `docs/tasmac_findings.md`).
- `road_notifications.json` is hand-curated and tracked in git.

## 6. Network and external dependencies

The fetcher scrapes government portals. Before any demo, from the server confirm they are reachable:
`curl -I https://tnreginet.gov.in` and `curl -kI https://eservices.tn.gov.in`.
Outbound internet is required (portals, AI APIs if enabled). These portals may block or rate-limit cloud IP ranges; if so, set `TNREGINET_PROXY_ORIGIN`.

## 7. CI/CD (to design)

Suggested: GitHub Actions builds the images, pushes to GHCR, then deploys over SSM or SSH (`docker compose pull && up -d`). The existing `deploy.yml` and `deploy/deploy.sh` show the previous pattern, but they target the legacy layout and are triggered from `legacy-main`.

## 8. Open questions for the team

1. Share the existing EC2 box, or create a new one? What are its type, RAM and free disk?
2. Always-on, or demo hours only (affects the stop/start schedule)?
3. Domain name and TLS approach?
4. Which districts must be available (default demo set vs statewide)?
5. Is AI enabled in production? If so, which provider keys, and where are they stored?
6. Is x86 or ARM preferred (ARM saves about 20%, but images must be built for it)?
7. Who gets access (basic auth now), and is something stronger needed?
