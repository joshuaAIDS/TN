#!/usr/bin/env bash
# PlotChoice on one EC2 instance (Ubuntu 22.04 / 24.04 or Amazon Linux 2023), from the repo checkout.
#
#   bash deploy/ec2.sh            install Docker, build the map data, create the demo login, start everything
#   bash deploy/ec2.sh status     containers, health of the map API and the fetcher, disk use
#   bash deploy/ec2.sh logs [web|api|fetcher]
#   bash deploy/ec2.sh restart    restart the three containers
#   bash deploy/ec2.sh update     git pull, rebuild and restart (map data kept)
#   bash deploy/ec2.sh data       build any map data layer that is still missing, then restart the API
#   bash deploy/ec2.sh password   set a new demo login
#   bash deploy/ec2.sh stop       stop and remove the containers (data and settings kept)
#
# Every step checks what is already done, so the first command is safe to run again.
# Settings (environment variables, all optional):
#   DEMO_USER, DEMO_PASSWORD   demo login (default user "demo" and a random password, shown once)
#   WEB_PORT                   public port (default 80)
#   SKIP_DATA=1                do not build the map data (for data copied in with rsync)
#   DATA_ARGS                  extra arguments for tools/build_all.py, for example "--low-memory"
set -euo pipefail

APP="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="$APP/deploy/docker-compose.yml"
HTPASSWD="$APP/deploy/htpasswd"
LOGIN_FILE="$HOME/.plotchoice-demo-login"
DATA="$APP/backend/data"
IMAGE=plotchoice-backend
export WEB_PORT="${WEB_PORT:-80}"
COMPOSE_VERSION=v2.29.7

say() { printf '\n==> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
SUDO=""; [ "$(id -u)" -eq 0 ] || SUDO="sudo"

install_docker() {
    if command -v docker >/dev/null 2>&1 && $SUDO docker compose version >/dev/null 2>&1; then return; fi
    say "Installing Docker"
    if command -v apt-get >/dev/null 2>&1; then
        $SUDO apt-get update -q
        $SUDO apt-get install -y -q docker.io git curl openssl
        $SUDO apt-get install -y -q docker-compose-v2 || $SUDO apt-get install -y -q docker-compose-plugin
    elif command -v dnf >/dev/null 2>&1; then
        $SUDO dnf install -y -q docker git openssl
        if ! $SUDO docker compose version >/dev/null 2>&1; then
            $SUDO mkdir -p /usr/local/lib/docker/cli-plugins
            $SUDO curl -fsSL -o /usr/local/lib/docker/cli-plugins/docker-compose \
                "https://github.com/docker/compose/releases/download/$COMPOSE_VERSION/docker-compose-linux-$(uname -m)"
            $SUDO chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
        fi
    else
        die "no apt-get or dnf on this machine. Install Docker with the compose plugin, then run this again."
    fi
    $SUDO systemctl enable --now docker
    [ -z "$SUDO" ] || $SUDO usermod -aG docker "$USER" || true
}

DOCKER=(docker)
pick_docker() { docker info >/dev/null 2>&1 || DOCKER=($SUDO docker); }
dc() { "${DOCKER[@]}" compose -f "$COMPOSE_FILE" "$@"; }

ensure_env() {
    local env="$APP/backend/fetcher/.env"
    if [ ! -f "$env" ]; then
        cp "$APP/backend/fetcher/.env.example" "$env"
        chmod 600 "$env"
        echo "    Created backend/fetcher/.env from the example. Add the AI keys or the GI Viewer login there if needed."
    fi
}

set_login() {
    local user="${DEMO_USER:-demo}" pass="${DEMO_PASSWORD:-}"
    [ -n "$pass" ] || pass="$(openssl rand -base64 12 | tr -d '/+=' | cut -c1-12)"
    printf '%s:%s\n' "$user" "$(openssl passwd -apr1 "$pass")" > "$HTPASSWD"
    chmod 644 "$HTPASSWD"
    printf 'user: %s\npassword: %s\n' "$user" "$pass" > "$LOGIN_FILE"
    chmod 600 "$LOGIN_FILE"
    echo "    Demo login: user '$user', password '$pass' (also saved in $LOGIN_FILE)."
}

ensure_login() {
    [ -d "$HTPASSWD" ] && rmdir "$HTPASSWD" 2>/dev/null || true   # left by a compose start without the file
    if [ -s "$HTPASSWD" ]; then echo "    Demo login already set (see $LOGIN_FILE)."; else set_login; fi
}

check_port() {
    [ -n "$(dc ps -q web 2>/dev/null)" ] && return
    if (command -v ss >/dev/null 2>&1 && ss -ltn | grep -qE "[:.]$WEB_PORT\s"); then
        die "port $WEB_PORT is already in use on this machine. Free it, or run again with WEB_PORT=8080."
    fi
}

build_data() {
    say "Map data"
    if [ "${SKIP_DATA:-}" = "1" ]; then echo "    SKIP_DATA=1: using the data already in backend/data."; return; fi
    if [ "${1:-}" != "always" ] && [ -f "$DATA/districts/index.json" ]; then
        echo "    Already built. To add layers that are still missing: bash deploy/ec2.sh data"
        return
    fi
    echo "    Building from the public sources (TNGIS, OpenStreetMap, CGWB). The first build takes 1-2 hours."
    mkdir -p "$DATA" "$APP/backend/downloads"
    dc build api
    # shellcheck disable=SC2086
    "${DOCKER[@]}" run --rm -e PYTHONUTF8=1 -w /app/backend \
        -v "$DATA:/app/backend/data" -v "$APP/backend/downloads:/app/backend/downloads" \
        "$IMAGE" python tools/build_all.py ${DATA_ARGS:-} ||
        die "a map data step failed (the reason is above). Run 'bash deploy/ec2.sh data' to continue; finished steps are skipped."
    [ -f "$DATA/districts/index.json" ] || die "the map data build did not finish. Run 'bash deploy/ec2.sh data' to continue."
}

in_web() { dc exec -T web wget -qO- -T 5 "http://api:8000$1" 2>/dev/null; }

wait_ready() {
    say "Waiting for the map API to load the parcels (up to 6 minutes)"
    for _ in $(seq 1 72); do
        if in_web /api/meta >/dev/null; then
            echo "    Map API is up."
            case "$(in_web /api/docs/status || true)" in
                *'"reachable": true'*|*'"reachable":true'*) echo "    Document fetcher is up." ;;
                *) echo "    WARNING: the map API cannot reach the document fetcher yet. See: bash deploy/ec2.sh logs fetcher" ;;
            esac
            return
        fi
        [ "$("${DOCKER[@]}" inspect -f '{{.State.Running}}' "$(dc ps -q api)" 2>/dev/null)" = "true" ] || {
            dc logs --tail 40 api; die "the map API stopped. The log is above."; }
        sleep 5
    done
    die "the map API did not answer within 6 minutes. See: bash deploy/ec2.sh logs api"
}

public_address() {
    local token ip
    token="$(curl -fsS -m 2 -X PUT http://169.254.169.254/latest/api/token \
        -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' 2>/dev/null || true)"
    ip="$(curl -fsS -m 2 -H "X-aws-ec2-metadata-token: $token" \
        http://169.254.169.254/latest/meta-data/public-ipv4 2>/dev/null || true)"
    [ -n "$ip" ] || ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
    [ "$WEB_PORT" = "80" ] && echo "http://$ip" || echo "http://$ip:$WEB_PORT"
}

up() {
    install_docker
    pick_docker
    say "Settings"
    ensure_env
    ensure_login
    build_data "${1:-}"
    check_port
    say "Building and starting web, api and fetcher"
    dc up -d --build --remove-orphans
    wait_ready
    say "Done"
    echo "    Open $(public_address) and sign in with the demo login ($LOGIN_FILE)."
    echo "    The security group must allow port $WEB_PORT. Ports 8000 and 8001 stay closed."
}

status() {
    pick_docker
    dc ps
    printf '\nMap API: '; in_web /api/meta >/dev/null && echo "up" || echo "not answering"
    printf 'Fetcher: '; in_web /api/docs/status || echo "not answering"
    printf '\n\nDisk: '; df -h "$APP" | awk 'NR==2 {print $4 " free of " $2}'
    echo "Address: $(public_address)"
}

case "${1:-up}" in
    up) up ;;
    status) status ;;
    logs) pick_docker; dc logs --tail 200 -f ${2:-} ;;
    restart) pick_docker; dc restart; wait_ready ;;
    update)
        git -C "$APP" pull --ff-only
        exec bash "$APP/deploy/ec2.sh" up ;;
    data) install_docker; pick_docker; build_data always; dc restart api; wait_ready ;;
    password) pick_docker; set_login; dc restart web ;;
    stop) pick_docker; dc down ;;
    *) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
