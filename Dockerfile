# syntax=docker/dockerfile:1

# ---- base: pinned Node LTS on Debian slim (glibc: prebuilt argon2/native binaries work) ----
FROM node:24-slim AS base
WORKDIR /app
ENV npm_config_update_notifier=false

# ---- deps: full install (dev deps needed to build) ----
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci

# ---- build: compile web (Vite) and api (tsc, incl. generated Prisma client) ----
FROM deps AS build
COPY . .
RUN npm run build

# ---- prod-deps: runtime dependencies of the API only ----
FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --workspace apps/api && npm cache clean --force

# ---- runtime ----
FROM base AS runtime
ENV NODE_ENV=production PORT=3000
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=node:node /app/apps/api/prisma ./apps/api/prisma
COPY --from=build --chown=node:node /app/apps/api/prisma.config.ts ./apps/api/prisma.config.ts
COPY --from=build --chown=node:node /app/apps/web/dist ./apps/web/dist

USER node
WORKDIR /app/apps/api
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Render free tier has no pre-deploy hook, so apply pending migrations on start
# (`migrate deploy` only applies committed migrations; never `migrate dev` in prod).
CMD ["sh", "-c", "../../node_modules/.bin/prisma migrate deploy && exec node dist/server.js"]
