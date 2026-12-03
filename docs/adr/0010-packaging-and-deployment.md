# ADR-0010: Multi-stage Docker image; container platform with one-shot migrations

- **Status:** Accepted
- **Date:** 2026-12-03

## Decision

- Multi-stage `Dockerfile`: `deps` → `build` → `prod-deps` → `runtime` (Alpine, prod deps only, non-root
  `node`, `tini` as PID 1 for signal forwarding, `HEALTHCHECK` on `/health/live`). `APP_VERSION`/`GIT_COMMIT`
  as build args, surfaced by `/health/live`.
- `docker-compose.yml`: `db` → `migrate` (one-shot, runtime image) → `seed` (dev only) → `api`.
- Target platform: any container orchestrator (ECS Fargate / Cloud Run / Kubernetes). Migrations run as a
  pre-deploy job; rolling deploy gated on `/health/ready`; rollback = previous image tag (migrations are
  additive / expand-contract so the previous version keeps working).
- Secrets (`DATABASE_URL`) from the platform's secret manager, injected as env vars; never baked into images.

## Consequences

- pnpm 12 ships native binaries that Node 22's bundled corepack can't launch, so the image installs the pinned
  pnpm from npm (`PNPM_VERSION` build arg, matching `packageManager`).
