# Same Node ABI, glibc and Debian base in every stage for better-sqlite3.
FROM node:24-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.25.0 --activate

FROM base AS deps
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY . .
# No runtime env, DB, uploads, account or authentication secret is needed.
RUN test -s app/api/admin/backups/route.ts && pnpm build

FROM node:24-bookworm-slim AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 DATA_DIR=/data
WORKDIR /app
RUN groupadd --gid 1001 teater && useradd --uid 1001 --gid teater --no-create-home teater && mkdir -p /data/uploads && chown -R teater:teater /data && chmod 750 /data && chmod 700 /data/uploads
COPY --from=builder --chown=teater:teater /app/.next/standalone ./
COPY --from=builder --chown=teater:teater /app/.next/static ./.next/static
COPY --from=builder --chown=teater:teater /app/public ./public
COPY --from=builder --chown=teater:teater /app/dist/cli.mjs ./dist/cli.mjs
COPY --from=builder --chown=teater:teater /app/drizzle ./drizzle
COPY --chown=teater:teater scripts/entrypoint.sh scripts/healthcheck.mjs ./scripts/
USER 1001:1001
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 CMD ["node","scripts/healthcheck.mjs"]
ENTRYPOINT ["sh","scripts/entrypoint.sh"]
CMD ["serve"]
