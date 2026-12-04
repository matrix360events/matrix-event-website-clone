# Matrix Events website for the Hostinger VPS: pages, videos and the form/admin API in one small Node container.
# No npm dependencies and no build step. Build context is the repository root:
#   docker compose build      (from /docker/matrix-events, see docs/HOSTINGER_VPS.md)
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=8080

WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node web ./web
COPY --chown=node:node worker ./worker
COPY --chown=node:node platform ./platform
COPY --chown=node:node server ./server

USER node
EXPOSE 8080

# Liveness only: the pages must stay up even if Supabase is briefly unreachable.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/api/health >/dev/null || exit 1

CMD ["node", "server/node-server.mjs"]
