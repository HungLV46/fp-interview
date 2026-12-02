# syntax=docker/dockerfile:1.7
ARG NODE_VERSION=22.22.0
# Keep in sync with package.json#packageManager. pnpm 12 ships native binaries, which the
# corepack bundled with Node 22 cannot launch, so it is installed from npm instead.
ARG PNPM_VERSION=12.3.4

# ---- base: pinned Node + pinned pnpm
FROM node:${NODE_VERSION}-alpine AS base
ARG PNPM_VERSION
RUN npm install --global --no-fund --no-audit pnpm@${PNPM_VERSION}
WORKDIR /app

# ---- deps: full dependency tree, cached on lockfile changes only
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile

# ---- build: compile TS. Also used by docker compose as the one-shot "seed" tool image.
FROM deps AS build
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
COPY scripts ./scripts
COPY fp-web-challenge/facility-search-api/assets ./fp-web-challenge/facility-search-api/assets
RUN pnpm build

# ---- prod-deps: runtime dependencies only
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --prod

# ---- runtime: no compiler, no dev deps, no package manager, non-root
FROM node:${NODE_VERSION}-alpine AS runtime
RUN apk add --no-cache tini
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node

ARG APP_VERSION=0.0.0-dev
ARG GIT_COMMIT=unknown
ENV APP_VERSION=${APP_VERSION} GIT_COMMIT=${GIT_COMMIT}

EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:3000/health/live || exit 1
# tini as PID 1: forwards SIGTERM to Node (graceful drain) and reaps zombies.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
