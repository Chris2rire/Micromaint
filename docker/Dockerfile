# Image de Micromaint pour le serveur PIE-MAINT (ou tout serveur Linux / Windows avec Docker).
# Construction : docker compose -f docker/compose.yml build

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Outils d'exploitation (migrations, compte admin) avec leurs seules dépendances.
FROM node:22-bookworm-slim AS tools
WORKDIR /tools
RUN npm init -y >/dev/null && npm install --omit=dev --no-audit --no-fund postgres@3 @node-rs/argon2@2

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN groupadd -r micromaint && useradd -r -g micromaint micromaint
COPY --from=build --chown=micromaint:micromaint /app/.next/standalone ./
COPY --from=build --chown=micromaint:micromaint /app/.next/static ./.next/static
COPY --from=build --chown=micromaint:micromaint /app/public ./public
COPY --chown=micromaint:micromaint db/migrations ./db/migrations
COPY --from=tools /tools/node_modules ./tools/node_modules
COPY --chown=micromaint:micromaint scripts/migrate.mjs scripts/create-admin.mjs ./tools/
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh && mkdir -p /data/files && chown micromaint:micromaint /data/files
USER micromaint
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/entrypoint.sh"]
