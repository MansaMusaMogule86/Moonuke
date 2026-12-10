# syntax=docker/dockerfile:1.7
# DivaFans production image (self-hosted VPS). See docs/deployment-vps.md.
#
# One image serves three roles in deploy/docker-compose.yml:
#   app      next start (port 3000, behind Traefik)
#   migrate  pnpm db:migrate (one-shot, before app starts)
#   cron     deploy/cron.sh (email drain, blasts, security run, maintenance)
# The ops scripts run through tsx (a devDependency), so the full dependency
# tree is kept rather than Next's standalone output.

FROM node:22-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_HOME=/opt/corepack \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN corepack enable && corepack prepare pnpm@10 --activate && chmod -R a+rX /opt/corepack
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
# APP_URL is read at build time by next.config.ts (HSTS) and must be the real https origin.
ARG APP_URL
RUN test -n "$APP_URL" || (echo "build arg APP_URL is required" && exit 1)
ENV APP_URL=$APP_URL
RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app /app
# Private upload storage (A29); a named volume mounted here inherits this owner.
RUN mkdir -p /data/media && chown node:node /data/media
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000", "-H", "0.0.0.0"]
