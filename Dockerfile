# nvsk_api — pure-JS Node service (no native modules → slim Alpine, multi-arch).
# Build FOR the target arch:
#   docker build -t nvsk-api .                          # on the VM (same arch)
#   docker buildx build --platform linux/amd64,linux/arm64 -t <repo>/nvsk-api --push .
FROM node:20-alpine

# tini as PID 1 → forwards SIGTERM so `docker stop` shuts the DB pool / Redis client down cleanly.
RUN apk add --no-cache tini
ENTRYPOINT ["/sbin/tini", "--"]

WORKDIR /app

# Install production deps first for better layer caching.
# `npm ci` requires package-lock.json to be in sync with package.json.
# --omit=dev skips nodemon/eslint and the manual data-loader deps (xlsx, csv-parser);
# run assessment/scripts/*.js or scripts/update-gj-schools.js outside the container.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Application source (see .dockerignore for what's excluded).
COPY . .

ENV NODE_ENV=production
# SERVER_PORT is supplied at runtime (see .env.example); 3003 is the documented default.
EXPOSE 3003

# Run unprivileged — the app writes nothing to disk (logs go to stdout).
USER node

# Liveness via the built-in public health endpoint.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.SERVER_PORT||3003)+'/api/ping').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Single Node process (one core). For multi-core: run N replicas, or add pm2 and use
# `pm2-runtime -i max server.js`. Keep Postgres pool(50) × instances ≤ Postgres max_connections.
CMD ["node", "server.js"]
