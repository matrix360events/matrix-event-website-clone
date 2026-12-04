#!/usr/bin/env bash
# READ-ONLY checks before deploying the Matrix Events website next to n8n on the Hostinger VPS.
# Changes nothing: it only lists containers, networks, ports and DNS, and prints the routing lines of
# n8n's compose file (secrets are filtered out). Run as root:  bash preflight.sh
set -u
N8N_DIR="${N8N_DIR:-/docker/n8n}"
section() { printf '\n=== %s ===\n' "$1"; }

section "System"
. /etc/os-release 2>/dev/null && echo "$PRETTY_NAME"
echo "Hostname: $(hostname -f)"
free -h | sed -n '1,2p'
df -h / | tail -1
docker --version
docker compose version

section "Running containers"
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'

section "Docker networks"
docker network ls --format 'table {{.Name}}\t{{.Driver}}'

section "Who listens on 80, 443 and 3080"
ss -ltnpH 2>/dev/null | grep -E ':(80|443|3080)\b' || echo "(none)"

section "Traefik container(s) and their networks"
for c in $(docker ps --format '{{.Names}} {{.Image}}' | awk 'tolower($0) ~ /traefik/ {print $1}'); do
  echo "$c: image $(docker inspect -f '{{.Config.Image}}' "$c")"
  echo "  networks: $(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$c")"
  echo "  args:"
  docker inspect -f '{{range .Args}}{{println .}}{{end}}' "$c" | grep -E 'entrypoints|certificatesresolvers|providers\.docker|redirections|network' | sed 's/acme\.email=.*/acme.email=<hidden>/; s/^/    /'
done

section "Routing lines in $N8N_DIR/docker-compose.yml (no secrets)"
if [ -f "$N8N_DIR/docker-compose.yml" ]; then
  grep -nE 'traefik|entrypoints|certresolver|certificatesresolvers|exposedbydefault|redirections|networks:|external|ports:|"?[0-9]+:[0-9]+' "$N8N_DIR/docker-compose.yml" \
    | grep -viE 'password|secret|token|key=|apikey|acme\.email' || true
else
  echo "Not found. Set N8N_DIR=/path/to/n8n and run again."
fi

section "Does a test hostname resolve to this server? (no DNS change needed if yes)"
HN="$(hostname -f)"
echo "Server IP(s): $(hostname -I 2>/dev/null)"
echo "n8n.$HN    -> $(getent hosts "n8n.$HN" | awk '{print $1}' | tr '\n' ' ')"
echo "events.$HN -> $(getent hosts "events.$HN" | awk '{print $1}' | tr '\n' ' ')"

section "Existing Matrix Events project (should not exist yet)"
ls -la /docker/matrix-events 2>/dev/null || echo "/docker/matrix-events does not exist (expected)"

printf '\nDone. Nothing was changed. Share this output (it contains no passwords) to fill in routing.env.\n'
