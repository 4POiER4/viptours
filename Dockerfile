FROM node:22-bookworm-slim AS base
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates libatomic1 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json .npmrc ./
RUN npm ci --include=dev --include=optional
COPY . .
RUN npm run build
RUN node -e "const fs = require('node:fs'); const file = 'dist/server/wrangler.json'; const config = JSON.parse(fs.readFileSync(file, 'utf8')); config.d1_databases.find(db => db.binding === 'DB').migrations_dir = '../.openai/drizzle'; fs.writeFileSync(file, JSON.stringify(config));"

FROM base AS runtime
ENV NODE_ENV=production SITES_RUNTIME_ROOT=/data/runtime
COPY --from=build /app/package.json /app/package.json
COPY --from=build /app/node_modules /app/node_modules
COPY --from=build /app/dist /app/dist
COPY --from=build /app/scripts/sites-env.mjs /app/scripts/tool-environment.mjs /app/scripts/
COPY --from=build /app/docker/ /app/docker/
RUN mkdir -p /data /backups /app/dist/server/.wrangler && chown node:node /data /backups /app/dist/server/.wrangler
USER node
EXPOSE 8080 8443
CMD ["node", "docker/server.mjs"]
