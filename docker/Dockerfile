FROM node:22-bookworm-slim AS node-runtime
RUN apt-get update \
  && apt-get install --yes --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM node-runtime AS manifests
ENV HUSKY=0
RUN npm install --global pnpm@10.34.4
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

FROM manifests AS build
RUN pnpm install --frozen-lockfile --config.node-linker=hoisted
COPY . .

FROM build AS api-build
RUN pnpm --filter api prisma:generate && pnpm --filter api build

FROM manifests AS api-dependencies
RUN pnpm install --prod --ignore-scripts --frozen-lockfile --filter api... --config.node-linker=hoisted

FROM node-runtime AS api-runtime
ENV NODE_ENV=production
COPY --from=api-dependencies /app/node_modules /app/node_modules
COPY --from=api-build /app/node_modules/.prisma /app/node_modules/.prisma
COPY --from=api-build /app/apps/api/dist /app/apps/api/dist
COPY --from=api-build /app/apps/api/package.json /app/apps/api/package.json
WORKDIR /app/apps/api
USER node

FROM api-runtime AS api
ENV PORT=3001
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/health/live', {signal:AbortSignal.timeout(4000)}).then(r => {if (!r.ok) process.exitCode = 1}).catch(() => {process.exitCode = 1})"
CMD ["node", "dist/main.js"]

FROM api-runtime AS worker
USER root
RUN apt-get update \
  && apt-get install --yes --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-eng libvips-tools \
  && rm -rf /var/lib/apt/lists/*
USER node
ENV WORKER_HEALTH_PORT=3002
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.WORKER_HEALTH_PORT + '/ready', {signal:AbortSignal.timeout(4000)}).then(r => {if (!r.ok) process.exitCode=1}).catch(() => {process.exitCode=1})"
CMD ["node", "dist/worker.js"]

FROM api-build AS migrate
USER node
CMD ["pnpm", "--filter", "api", "exec", "prisma", "migrate", "deploy"]

FROM build AS web-build
ARG NEXT_PUBLIC_API_URL=/v1
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
RUN pnpm --filter web build

FROM node-runtime AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=web-build /app/apps/web/.next/standalone /app
COPY --from=web-build /app/apps/web/.next/static /app/apps/web/.next/static
COPY --from=web-build /app/apps/web/public /app/apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/login', {signal:AbortSignal.timeout(4000)}).then(r => {if (!r.ok) process.exitCode = 1}).catch(() => {process.exitCode = 1})"
CMD ["node", "apps/web/server.js"]
