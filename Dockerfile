# Build and test. Ship just the runtime and generated application.
FROM node:24-bookworm AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --no-audit --no-fund

# The laptop only uses this target. All source mounts are read-only.
FROM deps AS live
COPY --chown=node:node . .
RUN npm run generate \
 && node node_modules/typescript/bin/tsc -p api --incremental --tsBuildInfoFile api/dist/live.tsbuildinfo \
 && chown -R node:node /app/web /app/api
USER node
ENV MILEPOST_WATCH=1
CMD ["node","scripts/start.mjs","dev"]

FROM deps AS production-deps
# Keep Prisma migrate for startup, leave test, browser, TS and Nest CLI packages behind.
RUN node --input-type=module -e "import fs from 'node:fs'; const file='api/package.json'; const p=JSON.parse(fs.readFileSync(file)); p.dependencies.prisma=p.devDependencies.prisma; delete p.devDependencies.prisma; fs.writeFileSync(file,JSON.stringify(p));" \
 && npm prune --omit=dev --offline --ignore-scripts --no-audit --no-fund

FROM deps AS build
COPY . .
RUN npm run build && npm test
RUN mkdir openssl && cp --parents /usr/bin/openssl /usr/lib/*-linux-gnu/libssl.so.3 /usr/lib/*-linux-gnu/libcrypto.so.3 openssl/

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/openssl/ /
ENV PRISMA_SCHEMA_ENGINE_BINARY=/app/node_modules/@prisma/engines/schema-engine-debian-openssl-3.0.x
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/api/dist ./api/dist
COPY --from=build /app/api/prisma ./api/prisma
COPY --from=build /app/api/prisma.config.ts /app/api/package.json ./api/
COPY --from=build /app/web/.next ./web/.next
COPY --from=build /app/web/public ./web/public
COPY --from=build /app/web/package.json /app/web/next.config.mjs ./web/
COPY --from=build /app/scripts/start.mjs ./scripts/
COPY --from=build /app/package.json ./
EXPOSE 3000
USER node
CMD ["node","scripts/start.mjs"]
