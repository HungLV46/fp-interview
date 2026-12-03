# Facility Search API

A secure, low-latency REST API for searching fitness facilities by name and reading their details.
It is my solution to Option 1 of the FP web challenge ([brief](fp-web-challenge/facility-search-api/README.md)).

**Stack:** TypeScript 6 · Node 22 · NestJS 12 on Fastify 5 · PostgreSQL 18 (`pg_trgm`, `unaccent`, PostGIS) ·
Kysely · zod 4 + OpenAPI 3.1 · Vitest + Testcontainers · Docker.

> **Status: scaffold.** Auth, details, amenities, health, metrics, OpenAPI docs, rate limiting, migrations and
> seeding work and are tested. **Search (`GET /v1/facilities`) returns `501`**: the query is the next step, designed
> in [ADR-0003](docs/adr/0003-search-strategy.md). Progress is tracked in the
> [acceptance checklist](docs/acceptance-checklist.md).

## Quick start

Requirements: Docker. For local development, also Node 22 (`.nvmrc`) and pnpm 12.

```bash
docker compose up --build        # db → migrate → seed (100 sample facilities) → api
open http://localhost:3000/docs  # interactive API reference (Scalar)
```

Get a token and call the API (the mock accepts any email; the password `error` simulates a failed login):

```bash
TOKEN=$(curl -s -X POST localhost:3000/v1/auth/login -H 'content-type: application/json' \
  -d '{"email":"jane@example.com","password":"x"}' | jq -r .accessToken)

curl -s localhost:3000/v1/facilities/facility-001 -H "authorization: Bearer $TOKEN"
curl -s localhost:3000/v1/amenities              -H "authorization: Bearer $TOKEN"
```

### Local development (without the API container)

```bash
pnpm install
cp .env.example .env
docker compose up -d db
pnpm db:migrate && pnpm db:seed
pnpm dev                          # http://localhost:3000, restarts on change
```

## Endpoints

| Method | Path                                          | Auth   | Purpose                                             |
| ------ | --------------------------------------------- | ------ | --------------------------------------------------- |
| GET    | `/v1/facilities?q=&amenities=&limit=&cursor=` | Bearer | Search (typeahead) / browse: **501 for now**        |
| GET    | `/v1/facilities/{id}`                         | Bearer | Details: name, address, amenities, coordinates      |
| GET    | `/v1/amenities`                               | Bearer | Valid values for the amenity filter                 |
| POST   | `/v1/auth/login`                              | —      | Mock token (only if `AUTH_MOCK_LOGIN_ENABLED=true`) |
| GET    | `/health/live`, `/health/ready`               | —      | Liveness / readiness probes                         |
| GET    | `/metrics`                                    | —      | Prometheus metrics                                  |
| GET    | `/docs`, `/openapi.json`                      | —      | API reference and OpenAPI 3.1 document              |

Every error uses one shape, RFC 9457 `application/problem+json`, with a stable `code` and a `requestId`.
Details: [docs/api.md](docs/api.md).

## Commands

| Command                                        | What it does                                                  |
| ---------------------------------------------- | ------------------------------------------------------------- |
| `pnpm dev` / `pnpm build` / `pnpm start`       | Run in watch mode / compile to `dist/` / run the build        |
| `pnpm test`                                    | All tests (integration tests need Docker, for Testcontainers) |
| `pnpm test:unit` / `pnpm test:int`             | Unit only (no I/O, about 1 s) / integration only              |
| `pnpm test:coverage`                           | All tests with the 80% coverage gate (as CI runs them)        |
| `pnpm lint` / `pnpm typecheck` / `pnpm format` | ESLint / `tsc --noEmit` / Prettier                            |
| `pnpm db:migrate` / `db:migrate:status`        | Apply / list migrations                                       |
| `pnpm db:seed` / `pnpm db:reset`               | Load sample data / revert, re-apply and seed (not in prod)    |
| `pnpm seed:generate --count 100000`            | Generate a deterministic synthetic dataset                    |
| `pnpm bench`                                   | autocannon benchmark ([protocol](bench/README.md))            |

Configuration is environment variables only, validated at boot. See [`.env.example`](.env.example).

## Project layout

```
src/
  main.ts, app.module.ts      process entry point and composition root
  config/                     env schema (zod) → typed config
  common/                     errors (RFC 9457), validation, pagination, rate limiting, request id
  infrastructure/             database (Kysely, migrations), observability (logs, metrics)
  modules/
    auth/                     token verification port, mock + caching verifiers, guard, login
    facilities/               domain → application → infrastructure (Postgres) → http
    health/                   liveness, readiness, graceful drain
  openapi/                    OpenAPI document generated from the zod schemas
test/                         integration tests (real app + real Postgres)
scripts/                      seed and synthetic data generator
bench/                        load benchmarks
docs/                         design docs and ADRs
```

Each feature module keeps HTTP, use cases and storage apart. Search and token verification sit behind ports,
so the search backend or the identity provider can change without touching HTTP code.
See [docs/architecture.md](docs/architecture.md).

## Design documentation

| Document                                             | Contents                                                             |
| ---------------------------------------------------- | -------------------------------------------------------------------- |
| [Requirements and assumptions](docs/requirements.md) | Functional and non-functional targets, how ambiguities were resolved |
| [Architecture](docs/architecture.md)                 | Current and target production architecture, module rules             |
| [API](docs/api.md)                                   | Endpoints, parameters, status codes, error format                    |
| [Database](docs/database.md)                         | Migrations, seeds, rollout policy                                    |
| [Testing strategy](docs/testing-strategy.md)         | Test levels and what is deliberately not tested                      |
| [Trade-offs](docs/trade-offs.md)                     | Shortcuts taken and what changes in production                       |
| [Production readiness](docs/production-readiness.md) | What is in place, prioritized roadmap, failure modes                 |
| [Architecture decisions](docs/adr/)                  | ADR-0001 to ADR-0011                                                 |
| [AI usage](docs/ai-usage.md)                         | How AI tools were used, and the agent instructions                   |

## Assumptions, trade-offs and production changes

The brief asks for these in the README. Short versions here; reasoning in the linked docs.

**Assumptions** ([full list](docs/requirements.md#ambiguities-resolved-assumptions))

- "Real-time" means typeahead-friendly: low latency and small pages, not WebSockets.
- Matching is a substring match on normalized text: case-, accent- and punctuation-insensitive, no typo tolerance.
- Amenity filters use exact names, case-insensitive, with AND semantics. An unknown amenity is a `400`.
- Any authenticated member can see every facility.

**Trade-offs** ([full list](docs/trade-offs.md))

- PostgreSQL from day one instead of an in-memory index, so scaling to 100k+ records needs no rewrite.
- Verified tokens are cached for up to 5 minutes. This removes the mock's 100–500 ms delay from every request,
  at the cost of slower revocation.
- Rate-limit counters live in memory, which is correct for one replica only.
- Search responses have no `total`: counting costs as much as searching.

**For production** ([roadmap](docs/production-readiness.md))

- Verify real JWTs against the identity provider's JWKS and turn off mock login.
- Store rate-limit counters in Redis; move `/metrics` to an internal port.
- Add OpenTelemetry tracing, SLOs and alerts; add read replicas and a connection pooler as traffic grows.

## Working with AI agents

[`AGENTS.md`](AGENTS.md) holds the instructions for AI coding agents: how to verify a change and the project rules
that the code alone does not reveal. [`CLAUDE.md`](CLAUDE.md) imports it for Claude Code, and
[`.claude/settings.json`](.claude/settings.json) allows the safe check commands and formats every file the agent
edits.
