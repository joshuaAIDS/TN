# Deploy PlotChoice on EC2

One script, [`deploy/ec2.sh`](ec2.sh), sets up a fresh instance and runs the app. It:

1. installs Docker and the compose plugin,
2. builds the map data from the public sources,
3. creates the demo login,
4. builds and starts the three containers, then checks that they answer.

| Container | Role                                                       | Reachable from      |
| --------- | ---------------------------------------------------------- | ------------------- |
| `web`     | nginx: the React app, the demo login, `/api` proxy         | port 80 (public)    |
| `api`     | map API, `backend/server.py`                               | the containers only |
| `fetcher` | document fetcher (EC, Patta, FMB), Playwright Chromium     | the containers only |

## 1. The instance (once)

- **Machine:** Ubuntu 22.04 or 24.04 (Amazon Linux 2023 also works).
- **Size:** t3.xlarge (4 vCPU, 16 GB), 40 GB disk.
- **Region:** `ap-south-1` (Mumbai), so the government portals respond quickly.
- **Security group:** allow 22 (SSH, your IP only) and 80. Do not open 8000 or 8001.

## 2. Install and start: one command

```bash
git clone https://github.com/realestate192/re-legal-demo.git
cd re-legal-demo
bash deploy/ec2.sh
```

The repository is private, so `git clone` asks for a GitHub user name and a personal access token. A read-only deploy key works too.

The first run takes **1 to 2 hours**, because it builds the map data (TNGIS parcels, OpenStreetMap layers, CGWB wells). If the SSH session drops, the run stops. So for the first run, start it in the background:

```bash
nohup bash deploy/ec2.sh > ~/plotchoice-setup.log 2>&1 &
tail -f ~/plotchoice-setup.log
```

At the end the script prints:

- the address to open, such as `http://13.233.x.x`;
- the demo login.

The login is also kept in `~/.plotchoice-demo-login`. Share it only with the people attending the demo.

**Faster: copy the map data from a laptop.** If a laptop already has the data, copy it before the first run and skip the build:

```bash
# on the laptop, from the repo folder
rsync -az backend/data/ ubuntu@<ec2-ip>:~/re-legal-demo/backend/data/
# on the instance
SKIP_DATA=1 bash deploy/ec2.sh
```

## 3. Commands after deployment

Run these on the instance, from the `re-legal-demo` folder.

| Command                                  | What it does                                                               |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `bash deploy/ec2.sh status`              | containers, map API and fetcher health, free disk, the address             |
| `bash deploy/ec2.sh logs`                | last 200 log lines of all containers, then follows them (Ctrl+C to leave)  |
| `bash deploy/ec2.sh logs fetcher`        | the same for one container: `web`, `api` or `fetcher`                      |
| `bash deploy/ec2.sh restart`             | restarts the three containers and waits until the map API answers          |
| `bash deploy/ec2.sh update`              | `git pull`, rebuilds the images and restarts; the map data is kept         |
| `bash deploy/ec2.sh data`                | builds any map data layer still missing (for example after a failed step)  |
| `bash deploy/ec2.sh password`            | new demo login with a random password                                      |
| `DEMO_PASSWORD=... bash deploy/ec2.sh password` | new demo login with the password you choose                         |
| `bash deploy/ec2.sh stop`                | stops and removes the containers; data, settings and login are kept       |
| `bash deploy/ec2.sh`                     | starts everything again after `stop` (finished steps are skipped)         |

## 4. Settings

Set these in front of the command, for example `WEB_PORT=8080 bash deploy/ec2.sh`.

| Variable                       | Default                     | Use                                                                        |
| ------------------------------ | --------------------------- | -------------------------------------------------------------------------- |
| `DEMO_USER`, `DEMO_PASSWORD`   | `demo`, random              | demo login on the first run or with `password`                             |
| `WEB_PORT`                     | `80`                        | public port, when 80 is taken by another service                           |
| `SKIP_DATA`                    | off                         | `1` uses the data already in `backend/data` (copied with rsync)            |
| `DATA_ARGS`                    | none                        | extra options for `tools/build_all.py`, such as `--low-memory` under 8 GB  |

### Keys and portal accounts

These go in `backend/fetcher/.env`, which the script creates from `.env.example` on the first run.

- AI keys: `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`.
- TNGIS GI Viewer login: `GIS_MOBILE`, `GIS_PASSWORD`.

After editing the file, run `bash deploy/ec2.sh restart`. The file stays on the instance and is never committed.

## 5. Before the demo

- [ ] `bash deploy/ec2.sh status` shows the map API and the fetcher as up.
- [ ] The portals open from the instance: `curl -I https://tnreginet.gov.in` and `curl -kI https://eservices.tn.gov.in`.
- [ ] Search one survey number. Fetch its Patta / Chitta and EC once through the app.
- [ ] Check that **Download records** in the plot panel saves both files.

Fetched PDFs stay on the server for 15 minutes (`DOWNLOAD_RETENTION_SECONDS`), so download them soon after fetching.

## 6. HTTPS (recommended)

1. Point a domain at the instance.
2. Put Caddy, or certbot with nginx, in front of port 80.
3. Open 443 in the security group.

## 7. When something fails

| Sign                                           | Check                                                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `port 80 is already in use`                    | another web server is running; stop it, or use `WEB_PORT=8080`                         |
| `a map data step failed`                       | the reason is printed above it; fix it and run `bash deploy/ec2.sh data`               |
| `the map API did not answer within 6 minutes`  | `bash deploy/ec2.sh logs api`; low memory is the usual cause                           |
| `cannot reach the document fetcher`            | `bash deploy/ec2.sh logs fetcher`                                                      |
| Patta or EC searches time out                  | the portal is slow or blocks the instance; retry, then check with the `curl` lines above |
| `permission denied` from Docker                | log out and back in once after the first run (the user was added to the docker group)  |

## 8. After the demo

1. Stop the containers: `bash deploy/ec2.sh stop`.
2. Stop the instance.
3. Rotate any key that was in `backend/fetcher/.env`.

`deploy/deploy.sh`, the root `Dockerfile` and the root `docker-compose.yml` belong to the older single-page app. The GitHub Actions workflow deploys them from the `legacy-main` branch. They are not used here.
