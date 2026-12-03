# Architecture

## Current solution

```mermaid
flowchart LR
  C[Client] -->|HTTPS + Bearer| F
  subgraph API["facility-search-api (stateless, N replicas)"]
    F["Fastify<br/>helmet · compress · CORS · request id<br/>access log + metrics hooks"] --> G1[AuthGuard<br/>global, fail-closed]
    G1 --> G2[RateLimitGuard<br/>per user → IP]
    G2 --> P[ZodValidationPipe]
    P --> CT[FacilitiesController<br/>DTO mapping only]
    CT --> S[FacilitiesService<br/>use cases]
    S --> PORT{{FacilitySearch port}}
    PORT --> PG[PostgresFacilitySearch<br/>Kysely]
    G1 --> TV{{TokenVerifier port}}
    TV --> CV[CachingTokenVerifier] --> MV[MockTokenVerifier] --> VM[vendored mock-auth.ts]
    X[ProblemDetailsFilter<br/>RFC 9457] -.catches everything.-> F
  end
  PG --> DB[(PostgreSQL 18<br/>pg_trgm · unaccent · PostGIS)]
  J[migrate job<br/>same image] --> DB
```

## Target production architecture

```mermaid
flowchart LR
  U[Clients] --> E[CDN / WAF<br/>pre-auth limits]
  E --> LB[API gateway / LB]
  LB --> A1[API replica] & A2[API replica] & A3[API replica]
  A1 & A2 & A3 --> R[(Redis<br/>rate-limit counters)]
  A1 & A2 & A3 -->|JWKS, cached| IDP[IdP / OIDC]
  A1 & A2 & A3 -->|reads| RR[(Postgres read replicas)]
  ADM[Admin API / ETL] --> PRIM[(Postgres primary)]
  PRIM --> RR
  PRIM -. CDC, when needed .-> OS[(OpenSearch)]
  A1 & A2 & A3 -. "FacilitySearch adapter swap" .-> OS
  A1 & A2 & A3 --> O[OTel collector → metrics · traces · logs]
```

## Evolving without rewrites

| Change                    | What changes                                                                         | What does not                |
| ------------------------- | ------------------------------------------------------------------------------------ | ---------------------------- |
| Real IdP                  | Add `JwksTokenVerifier`; one factory line in `auth.module.ts`                        | Guard, controllers, services |
| Multi-replica rate limits | Redis `ThrottlerStorage` in `rate-limit.module.ts`                                   | Guards, routes               |
| Read scaling              | Point `DATABASE_URL` at a read replica / pooler (PgBouncer)                          | Everything                   |
| Typo tolerance, synonyms  | `OpenSearchFacilitySearch` adapter + CDC; one factory line in `facilities.module.ts` | HTTP contract, service       |
| Geo search                | Add `near`/`radius` to `SearchCriteria`; `ST_DWithin` on the existing GiST index     | Other endpoints              |

## Layers and module boundaries

Feature-sliced (`modules/<feature>/`) with a light hexagonal split inside each feature. Features are the unit
of change; layers keep HTTP, use cases and storage apart.

```
src/
  main.ts                    process: config → app → listen; signals; fatal handlers
  app.module.ts              composition root (module graph, global guard/filter order)
  app.factory.ts             Fastify adapter + plugins; shared with tests
  config/                    env schema (zod) → typed AppConfig, injected via DI
  common/                    framework-level, feature-agnostic
    errors/                  domain errors, RFC 9457 mapping (pure) + filter
    validation/              ZodValidationPipe
    pagination/              opaque keyset cursor
    rate-limit/              throttler policies + per-user guard
    http/                    request id
  infrastructure/
    database/                Kysely handle, table types, migrations, migrate CLI
    observability/           pino options, Prometheus metrics, Fastify hooks
  modules/
    auth/        domain/ (AuthenticatedUser, TokenVerifier port)
                 infrastructure/ (Mock + Caching verifiers, vendored mock, mock IdP)
                 http/ (AuthGuard, @Public, @CurrentUser, login)
    facilities/  domain/ (Facility, FacilitySearch port)
                 application/ (FacilitiesService)
                 infrastructure/ (PostgresFacilitySearch, importFacilities)
                 http/ (controllers, zod DTO schemas, mappers)
    health/      live/ready, drain state
  openapi/                   document generated from zod schemas; /openapi.json
```

Rules: `domain/` imports nothing from Nest or Kysely. `application/` depends on ports only. `http/` never
touches the database. Adapters are plain classes constructed by factories.

**Exactly two ports**, where swapping is realistic: `FacilitySearch` and `TokenVerifier`. Not ported on purpose:
logger, config, clock (injected as a function where tests need it), metrics.

## Request walk-through: `GET /v1/facilities/facility-001`

1. Fastify assigns `request.id` (honours a safe `X-Request-Id`), helmet adds headers.
2. `AuthGuard`: route isn't `@Public()` → parse `Authorization: Bearer …` → `CachingTokenVerifier` (hit: ~µs;
   miss: mock verify 100–500 ms) → `request.user`.
3. `RateLimitGuard`: `default` policy, key `user:<id>`.
4. `ZodValidationPipe` validates `:id` (`^[a-z0-9][a-z0-9-]{0,63}$`) → 400 otherwise.
5. `FacilitiesService.getById` → `FacilitySearch.findById` → one SQL query (amenities via correlated
   `array_agg`, coordinates via `ST_Y/ST_X`) → `NotFoundError` → 404 if absent.
6. `toDetailsDto` maps explicitly; `Cache-Control: private, max-age=300`.
7. `onResponse` hook: access log (route template, status, duration, user id) + latency histogram.
