# Deploying the Matrix Events website on the Hostinger VPS

Branch: `hostinger-vps-deployment` (built on `vercel-supabase-render-migration`, which keeps the working Vercel preview).
Target: Hostinger KVM 2, Ubuntu 24.04, Docker Manager, n8n already running in Docker with its own Traefik proxy.

Nothing here changes n8n, DNS, the production domain or the Vercel preview.

## What runs

| Service | Where | New? |
| --- | --- | --- |
| `matrix-events-web`: pages, 12 videos, captions, fonts and the `/api/*` routes, one Node 22 process | Docker container on the VPS | **new** |
| Traefik: HTTPS certificates and routing by hostname | n8n's existing container | unchanged, reused |
| n8n | existing containers | unchanged |
| Supabase: enquiry storage (`site_records` table) and admin sign-in | Supabase cloud, the same project the Vercel preview uses | unchanged |

No database, cache, queue or separate front-end server runs on the VPS. The front end is static files, and the back end is a small API in the same process. One container serves both, and that keeps the API's same-origin check simple.

### What the container serves

- 15 pages: `index`, `what-we-create`, `work`, `stories`, `gallery`, `craft`, `production`, `digital`, `content`, `destinations`, `artists-speakers`, `talent`, `astrum`, `subscription`, `admin`.
- 46 MB of media: 12 MP4 videos (0.8–8.6 MB each, served with byte ranges so they seek and play on iPhones), 53 images, 3 web fonts and 1 caption file. Also `events.json`, `robots.txt` and `sitemap.xml`.
- API routes:

  | Route | Purpose |
  | --- | --- |
  | `POST /api/leads` | enquiry, talent and newsletter forms |
  | `POST /api/unsubscribe` | newsletter withdrawal |
  | `GET /api/admin/leads` | admin inbox (Supabase sign-in, owner email only) |
  | `GET /api/auth-config` | public sign-in settings for the admin page |
  | `GET /api/health` | health check |

- Outside services used by visitors' browsers: Google Fonts, WhatsApp, LinkedIn and Facebook links, and Supabase Auth (admin sign-in only).

## Ports

| Port | Used by | Exposure |
| --- | --- | --- |
| 80, 443 | n8n's Traefik (existing) | public, unchanged |
| 8080 | website, inside its container | Docker network only; Traefik connects here |
| 3080 | website | `127.0.0.1` only, for checks from the VPS; not reachable from outside |

No firewall change is needed.

## Files

From this repository:

| File | Purpose |
| --- | --- |
| `deploy/hostinger/Dockerfile` | `node:22-alpine` image, runs as the non-root `node` user, liveness check on `/api/health` |
| `deploy/hostinger/docker-compose.yml` | one service, joins n8n's proxy network, Traefik labels, read-only filesystem, 256 MB / 0.5 CPU limits |
| `deploy/hostinger/routing.env.example` | template for `.env` (hostname, Traefik names) |
| `deploy/hostinger/app.env.example` | template for `app.env` (Supabase keys) |
| `deploy/hostinger/preflight.sh` | read-only checks; prints what goes in `.env` |
| `.dockerignore` | keeps git data, tests, env files and CSV exports out of the image |

On the VPS:

```
/docker/matrix-events/
├── docker-compose.yml   copied from src/deploy/hostinger/
├── .env                 routing values (not secret)
├── app.env              Supabase keys, chmod 600, never committed
└── src/                 read-only git checkout of this branch
```

## Environment variables

`app.env` is passed into the container:

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | same as on Vercel |
| `SUPABASE_PUBLISHABLE_KEY` | same as on Vercel |
| `SUPABASE_SECRET_KEY` | a **new** secret key named `hostinger-vps`, so it can be revoked on its own |

Set in `docker-compose.yml` (not secret): `PORT=8080` and `TRUST_PROXY=1`. Traefik handles HTTPS and passes `X-Forwarded-Proto` and `X-Real-Ip`. Without `TRUST_PROXY=1` the forms reject every submission, because the server would think the page is on `http://`.

`.env` is read by Compose for the routing labels:

| Variable | Example | Source |
| --- | --- | --- |
| `SITE_HOST` | `events.srvXXXXXX.hstgr.cloud` | your choice; test hostname first |
| `TRAEFIK_NETWORK` | `n8n_default` | pre-flight |
| `TRAEFIK_HTTPS_ENTRYPOINT` | `websecure` | pre-flight |
| `TRAEFIK_HTTP_ENTRYPOINT` | `web` | pre-flight |
| `TRAEFIK_CERTRESOLVER` | `mytlschallenge` | pre-flight |
| `LOCAL_PORT` | `3080` | change only if pre-flight shows 3080 in use |

Compose refuses to start if any of these is missing.

## HTTPS and routing beside n8n

n8n's Traefik already holds ports 80 and 443 and reads routing labels from any container on the Docker host. The website container joins Traefik's network and carries labels for its own hostname. Traefik then requests a Let's Encrypt certificate for that hostname and routes it. n8n's labels, containers and certificate are untouched, and Traefik does not restart.

Do **not** install Hostinger's separate Traefik template from Docker Manager. It would compete with n8n's Traefik for ports 80 and 443.

Test hostname: `events.<vps-hostname>`. If pre-flight shows it already resolves to the VPS (as `n8n.<vps-hostname>` does), no DNS change is needed. If the certificate is refused (shared `hstgr.cloud` limits) or the name does not resolve, use a new staging subdomain on your own domain. That needs a new DNS record and your approval.

Moving to the production domain later means two things: add it to the `Host(...)` rule, for example ``Host(`a`) || Host(`b`)``, and change DNS. Both happen only after approval.

## Steps

### 0. Pre-flight (read-only)

```bash
curl -fsSL -o /tmp/preflight.sh <raw URL of deploy/hostinger/preflight.sh>   # or paste the file
bash /tmp/preflight.sh
```

Fill in `.env` from its output. It also confirms that port 3080 is free and that the test hostname resolves.

### 1. Read-only access to the private repository

```bash
ssh-keygen -t ed25519 -N "" -C "hostinger-vps matrix-events read-only" -f /root/.ssh/matrix_events_deploy
cat /root/.ssh/matrix_events_deploy.pub
```

Add the public key in GitHub, at Repository → Settings → Deploy keys → Add deploy key. Leave "Allow write access" **unticked**.

### 2. Project folder

```bash
mkdir -p /docker/matrix-events && cd /docker/matrix-events
GIT_SSH_COMMAND='ssh -i /root/.ssh/matrix_events_deploy -o IdentitiesOnly=yes' \
  git clone --branch hostinger-vps-deployment git@github.com:Matrix360repo/MatrixEventsWebsite.git src
git -C src config core.sshCommand 'ssh -i /root/.ssh/matrix_events_deploy -o IdentitiesOnly=yes'
cp src/deploy/hostinger/docker-compose.yml .
cp src/deploy/hostinger/routing.env.example .env
cp src/deploy/hostinger/app.env.example app.env
chmod 600 app.env
nano .env       # values from pre-flight
nano app.env    # Supabase URL, publishable key, new hostinger-vps secret key
```

### 3. Supabase

Under Authentication → URL Configuration → Redirect URLs, add `https://<SITE_HOST>/admin.html`.

### 4. Build and start

```bash
cd /docker/matrix-events
docker compose config --quiet     # checks every variable is set
docker compose build
docker compose up -d
docker compose ps                 # expect: healthy
docker compose logs --tail=20
```

### 5. Verify

```bash
curl -s http://127.0.0.1:3080/api/health                     # {"ready":true}
curl -sI https://<SITE_HOST>/ | head -1                      # HTTP/2 200
curl -sI http://<SITE_HOST>/ | grep -i location              # redirects to https
curl -sI -H 'Range: bytes=0-1023' https://<SITE_HOST>/assets/reel.mp4 | head -1   # 206
curl -sI https://n8n.<vps-hostname>/ | head -1               # n8n still answers
docker ps --format '{{.Names}}\t{{.Status}}'                 # n8n uptime unchanged
```

Then, in a browser:

- [ ] Every page.
- [ ] Videos, including seeking on an iPhone.
- [ ] Enquiry form, talent form, and newsletter sign-up and withdrawal.
- [ ] Admin sign-in link, inbox and CSV download.

Mark test entries clearly: the VPS and the Vercel preview share one Supabase inbox.

### Rollback

```bash
cd /docker/matrix-events && docker compose down
```

This removes only the website container. Its route disappears from Traefik, and n8n carries on.

### Updating later

```bash
cd /docker/matrix-events
git -C src pull
docker compose up -d --build
```
