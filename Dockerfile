FROM node:24.16.0-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM dependencies AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_BAARA_PUBLIC_ORIGIN=https://baara.awema.cloud
ARG NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=false
ENV NEXT_PUBLIC_BAARA_PUBLIC_ORIGIN=$NEXT_PUBLIC_BAARA_PUBLIC_ORIGIN
ENV NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=$NEXT_PUBLIC_GOOGLE_AUTH_ENABLED
# Release marker for the service worker cache; next.config.ts falls back to the build time.
ARG NEXT_PUBLIC_BAARA_BUILD=
ENV NEXT_PUBLIC_BAARA_BUILD=$NEXT_PUBLIC_BAARA_BUILD
RUN npm run typecheck && npm test && npm run build

FROM node:24.16.0-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
ENV BAARA_DATA_DIR=/data BAARA_MIGRATIONS_DIR=/app/drizzle BAARA_ALLOW_PLATFORM_AUTH=false BAARA_PAYMENTS_ENABLED=false BAARA_BILLING_ENFORCED=false BAARA_BETA_INVITES_REQUIRED=true
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/drizzle ./drizzle
COPY --from=build --chown=node:node /app/server ./server
COPY --from=build --chown=node:node /app/scripts ./scripts
RUN mkdir -p /data /app/.next/cache && chown -R node:node /data /app/.next/cache
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "umask 077; node scripts/migrate.ts && exec node server.js"]
