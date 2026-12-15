#!/usr/bin/env bash
# Deploys/redeploys the PlotChoice land-check map (re-legal-demo) on the plotchoice EC2 host.
#
# Run this ON THE EC2 INSTANCE, from the app's checkout (GitHub Actions SSHes in and runs it,
# see .github/workflows/deploy.yml):
#
#   cd ~/re-legal-demo && bash deploy/deploy.sh
#
# Steps:
#   1. git pull the latest code (docker-compose.yml / deploy/* on disk)
#   2. docker login to GHCR and pull the image GitHub Actions just built
#   3. docker compose up -d  (map + fetcher containers)
#   4. wait for the map to load its parcels and check it can reach the fetcher
#   5. merge deploy/nginx/re-legal-demo.conf.template into the shared "nginx" container's
#      config (replacing any previous copy), validate with nginx -t, reload with no downtime
#
# Env vars (all optional):
#   GHCR_READ_TOKEN  token with read:packages for ghcr.io/realestate192 (else: must already be logged in)
#   GITHUB_ACTOR     GHCR username (default realestate192)
#   IMAGE_TAG        image tag to run (default latest; pass a commit SHA to roll back)
#   DOMAIN           public hostname (default landdev.plotchoice.com)
#   MAP_HOST_PORT    localhost port the map is published on (default 8010)
#   NGINX_CONTAINER  name of the shared reverse-proxy container (default nginx)
#   SKIP_NGINX=1     skip step 5
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DOMAIN="${DOMAIN:-landdev.plotchoice.com}"
NGINX_CONTAINER="${NGINX_CONTAINER:-nginx}"
export IMAGE_TAG="${IMAGE_TAG:-latest}"
export MAP_HOST_PORT="${MAP_HOST_PORT:-8010}"
MAP_CONTAINER="re-legal-map"
TEMPLATE="$APP_DIR/deploy/nginx/re-legal-demo.conf.template"

cd "$APP_DIR"

if docker compose version >/dev/null 2>&1; then COMPOSE=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then COMPOSE=(docker-compose)
else echo "ERROR: neither 'docker compose' nor 'docker-compose' is installed." >&2; exit 1
fi

if [ -z "${_DEPLOY_PULLED:-}" ]; then
    echo "==> [1/5] Pulling latest code in $APP_DIR ..."
    git pull --ff-only
    # Re-run the freshly pulled copy of this script (bash reads scripts as it goes, so
    # continuing after git pull rewrote this file could run a mix of old and new lines).
    export _DEPLOY_PULLED=1
    exec bash "$APP_DIR/deploy/deploy.sh" "$@"
fi

echo ""
echo "==> [2/5] Logging into GHCR and pulling image tag '$IMAGE_TAG' ..."
if [ -n "${GHCR_READ_TOKEN:-}" ]; then
    echo "$GHCR_READ_TOKEN" | docker login ghcr.io -u "${GITHUB_ACTOR:-realestate192}" --password-stdin
else
    echo "    GHCR_READ_TOKEN not set — assuming this host is already logged into ghcr.io."
fi
"${COMPOSE[@]}" pull

echo ""
echo "==> [3/5] Starting/updating the map + fetcher containers ..."
if [ ! -f fetcher/.env ]; then
    cp fetcher/.env.example fetcher/.env
    echo "    Created fetcher/.env from the example (no AI keys: rule-based mode)."
    echo "    Add ANTHROPIC_API_KEY / GEMINI_API_KEY / GROQ_API_KEY there to enable AI, then re-run."
fi
mkdir -p runtime_data runtime_cache/ec_villages_cache
[ -f runtime_data/tasmac_shops.json ] || \
    echo "    Note: runtime_data/tasmac_shops.json not found — TASMAC distances will show 'not loaded'."
"${COMPOSE[@]}" up -d --remove-orphans

echo ""
echo "==> [4/5] Waiting for the map to load parcels (can take a few minutes) ..."
ok=""
for _ in $(seq 1 90); do
    if curl -fsS -o /dev/null "http://127.0.0.1:$MAP_HOST_PORT/api/meta"; then ok=1; break; fi
    if [ "$(docker inspect -f '{{.State.Running}}' "$MAP_CONTAINER" 2>/dev/null)" != "true" ]; then
        echo "ERROR: the map container stopped. Last log lines:" >&2
        docker logs --tail 40 "$MAP_CONTAINER" >&2 || true
        exit 1
    fi
    sleep 4
done
if [ -z "$ok" ]; then
    echo "ERROR: map did not answer on 127.0.0.1:$MAP_HOST_PORT within 6 minutes." >&2
    echo "       Check: ${COMPOSE[*]} logs --tail 100 map" >&2
    exit 1
fi
echo "    Map is up: $(curl -fsS "http://127.0.0.1:$MAP_HOST_PORT/api/meta" | head -c 200)"
status="$(curl -fsS "http://127.0.0.1:$MAP_HOST_PORT/api/docs/status" || true)"
echo "    Fetcher: $status"
case "$status" in
    *'"reachable":true'*) ;;
    *) echo "    WARNING: map cannot reach the fetcher yet. Check: ${COMPOSE[*]} logs --tail 100 fetcher" ;;
esac

echo ""
echo "==> [5/5] Syncing the nginx vhost for $DOMAIN ..."
if [ "${SKIP_NGINX:-}" = "1" ]; then
    echo "    SKIP_NGINX=1 — skipping."
elif ! docker inspect "$NGINX_CONTAINER" >/dev/null 2>&1; then
    echo "    WARNING: no container named '$NGINX_CONTAINER' — skipping nginx sync."
    echo "    The app is still reachable on the host at http://127.0.0.1:$MAP_HOST_PORT"
elif [ ! -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
    echo "    WARNING: no TLS certificate at /etc/letsencrypt/live/$DOMAIN/ — skipping nginx sync"
    echo "    (nginx would refuse the config). Issue the cert first (see deploy/README.md), then re-run."
else
    # Edit the host file that is bind-mounted as the container's nginx.conf, so the change
    # survives container restarts. Refuse to guess if it isn't bind-mounted.
    LIVE_CONF="$(docker inspect "$NGINX_CONTAINER" \
        --format '{{range .Mounts}}{{if eq .Destination "/etc/nginx/nginx.conf"}}{{.Source}}{{end}}{{end}}')"
    if [ -z "$LIVE_CONF" ] || [ ! -f "$LIVE_CONF" ]; then
        echo "    WARNING: $NGINX_CONTAINER's /etc/nginx/nginx.conf is not a host bind mount — skipping."
        echo "    Add this block to its config by hand (rendered from $TEMPLATE)."
    else
        NET_MODE="$(docker inspect "$NGINX_CONTAINER" --format '{{.HostConfig.NetworkMode}}')"
        if [ "$NET_MODE" = "host" ]; then
            UPSTREAM="http://127.0.0.1:$MAP_HOST_PORT"
            RESOLVER=""
        else
            # Put the map on nginx's network(s). Must be redone after every 'compose up',
            # because recreating the container drops networks compose doesn't know about.
            for net in $(docker inspect "$NGINX_CONTAINER" \
                    --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}'); do
                docker network connect "$net" "$MAP_CONTAINER" 2>/dev/null || true
                echo "    Map container attached to network '$net'."
            done
            UPSTREAM="http://$MAP_CONTAINER:8000"
            RESOLVER="    resolver 127.0.0.11 valid=10s ipv6=off;"
        fi

        BACKUP="$LIVE_CONF.bak.$(date +%Y%m%d%H%M%S)"
        cp -p "$LIVE_CONF" "$BACKUP"

        python3 - "$LIVE_CONF" "$TEMPLATE" "$DOMAIN" "$UPSTREAM" "$RESOLVER" <<'PYEOF'
import re, sys
conf_path, tpl_path, domain, upstream, resolver = sys.argv[1:6]
BEGIN, END = "# BEGIN re-legal-demo", "# END re-legal-demo"

conf = open(conf_path).read()
block = (open(tpl_path).read()
         .replace("__DOMAIN__", domain)
         .replace("__UPSTREAM__", upstream)
         .replace("__RESOLVER__", resolver))
block = f"{BEGIN} (managed by re-legal-demo/deploy/deploy.sh — edits here are overwritten)\n{block.rstrip()}\n{END}\n"

pattern = re.compile(re.escape(BEGIN) + r".*?" + re.escape(END) + r"\n?", re.S)
if pattern.search(conf):
    new = pattern.sub(lambda _: block, conf, count=1)
    action = "Replaced"
else:
    # A hand-added block for the same domain would clash ("conflicting server name")
    if re.search(r"server_name\s+[^;]*\b" + re.escape(domain) + r"\b", conf):
        sys.exit(f"ERROR: {domain} already has an unmanaged server block in {conf_path}; "
                 f"remove it so deploy.sh can manage it.")
    idx = conf.rfind("}")          # closing brace of the http {} block
    if idx == -1:
        sys.exit("ERROR: could not find the closing '}' of the http {} block")
    new = conf[:idx] + "\n" + block + conf[idx:]
    action = "Inserted"

if new == conf:
    print("    nginx block already up to date.")
else:
    # Write in place (same inode): a single-file bind mount would not see a replaced file.
    with open(conf_path, "r+") as f:
        f.seek(0); f.write(new); f.truncate()
    print(f"    {action} the {domain} server block in {conf_path}.")
PYEOF

        echo "    Validating with nginx -t inside $NGINX_CONTAINER ..."
        if docker exec "$NGINX_CONTAINER" nginx -t; then
            docker exec "$NGINX_CONTAINER" nginx -s reload
            echo "    nginx reloaded (backup of the previous config: $BACKUP)."
        else
            echo "ERROR: nginx rejected the config — restoring $BACKUP (nginx not reloaded)." >&2
            cat "$BACKUP" > "$LIVE_CONF"
            exit 1
        fi
    fi
fi

echo ""
echo "Deploy complete (image tag: $IMAGE_TAG). https://$DOMAIN should be live once DNS points here."
